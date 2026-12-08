/**
 * ai-indexer: consumes content-invalidation (v2 payload, same as the production mediadetails-api) and
 * keeps the vector index in sync.
 *
 *   master.published / content.changed -> re-embed if text changed (else no-op)
 *   master.archived / content.deleted  -> delete vector (syncContentVector also deletes any
 *                                         title that is no longer searchable)
 *   content.resync                     -> full backfill
 *
 * Idempotency: eventId is recorded in Mongo (unique index) before work starts; a redelivered
 * event is skipped. Per-title work is also hash-guarded, so a replay never re-embeds.
 * Retries: 3 attempts with backoff, then the event goes to ai_index_dead_letters.
 */
import { kafka } from '../clients/kafka.js';
import { closeMongo, getDb } from '../clients/mongo.js';
import { config } from '../config.js';
import { ensureVectorIndex } from '../modules/indexing/indexes.js';
import { backfillAllVectors, deleteVector, syncContentVector } from '../modules/indexing/vector-indexing.service.js';

const DELETE_TYPES = new Set(['master.archived', 'content.deleted']);
const MAX_ATTEMPTS = 3;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const collections = async () => {
	const db = await getDb();
	const processed = db.collection('ai_index_events');
	await processed.createIndex({ eventId: 1 }, { unique: true });
	return { processed, deadLetters: db.collection('ai_index_dead_letters') };
};

const handleEvent = async event => {
	if (event.resync || event.type === 'content.resync') {
		const total = await backfillAllVectors();
		return [{ action: 'resync', total }];
	}
	const ids = event.masterIds?.length ? event.masterIds : (event.docs || []).filter(d => d.c === 'master_detail').map(d => d.id);
	const results = [];
	for (const id of ids) {
		results.push(DELETE_TYPES.has(event.type) ? { id, action: await deleteVector(id) } : await syncContentVector(id));
	}
	return results;
};

const withRetry = async fn => {
	let lastError;
	for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
		try {
			return await fn();
		} catch (err) {
			lastError = err;
			console.warn(`[worker] attempt ${attempt}/${MAX_ATTEMPTS} failed: ${err.message}`);
			if (attempt < MAX_ATTEMPTS) await sleep(500 * 2 ** attempt);
		}
	}
	throw lastError;
};

const main = async () => {
	await ensureVectorIndex();
	const { processed, deadLetters } = await collections();
	// A fresh broker has no topic yet (in production, mediadetails-api's producer creates it at boot).
	const admin = kafka.admin();
	await admin.connect();
	await admin.createTopics({
		waitForLeaders: true,
		topics: [{ topic: config.kafka.contentTopic, numPartitions: 1, replicationFactor: 1 }]
	});
	await admin.disconnect();

	const consumer = kafka.consumer({ groupId: config.kafka.groupId });
	await consumer.connect();
	await consumer.subscribe({ topics: [config.kafka.contentTopic], fromBeginning: false });
	console.log(`[worker] listening on ${config.kafka.contentTopic} as ${config.kafka.groupId}`);

	await consumer.run({
		eachMessage: async ({ message }) => {
			let event;
			try {
				event = JSON.parse(message.value.toString());
				event = event.body || event;
			} catch (err) {
				console.error(`[worker] unparseable message skipped: ${err.message}`);
				return;
			}
			if (event.eventId) {
				try {
					await processed.insertOne({ eventId: event.eventId, type: event.type, received_at: new Date() });
				} catch (err) {
					if (err.code === 11000) {
						console.log(`[worker] duplicate event ${event.eventId} skipped`);
						return;
					}
					throw err;
				}
			}
			try {
				const results = await withRetry(() => handleEvent(event));
				console.log(`[worker] ${event.type}`, JSON.stringify(results));
			} catch (err) {
				console.error(`[worker] ${event.type} dead-lettered: ${err.message}`);
				await deadLetters.insertOne({ event, error: err.message, failed_at: new Date() });
				// Allow a manual replay of the same eventId later.
				if (event.eventId) await processed.deleteOne({ eventId: event.eventId });
			}
		}
	});

	const shutdown = async () => {
		await consumer.disconnect();
		await closeMongo();
		process.exit(0);
	};
	process.on('SIGINT', shutdown);
	process.on('SIGTERM', shutdown);
};

main().catch(err => {
	console.error('[worker] fatal', err);
	process.exit(1);
});

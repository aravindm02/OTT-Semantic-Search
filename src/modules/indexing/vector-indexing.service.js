/**
 * The ai-indexer's job: keep VECTOR_INDEX in step with master_detail.
 * Reads Mongo (never ES) because the description lives only in Mongo.
 */
import { ObjectId } from 'mongodb';
import { es, isNotFound } from '../../clients/elastic.js';
import { contentCollection } from '../../clients/mongo.js';
import { config } from '../../config.js';
import { buildEmbeddingText, contentHash, isSearchable } from '../content/content.text.js';
import { embedDocuments } from '../embeddings/embedding.service.js';

const toObjectId = id => (ObjectId.isValid(id) ? new ObjectId(String(id)) : id);

/** Hash of everything the vector doc carries: the embedded text AND the pre-filter fields. */
const vectorHash = (doc, text) =>
	contentHash(
		`${text}\n${JSON.stringify([doc.sho_type, doc.release_year, doc.default_language, doc.age_limit])}`,
		config.ollama.model
	);

const vectorDoc = (doc, vector, hash) => ({
	content_id: String(doc._id),
	title: doc.title,
	sho_type: doc.sho_type,
	release_year: doc.release_year,
	default_language: doc.default_language,
	age_limit: doc.age_limit,
	model: config.ollama.model,
	text_hash: hash,
	embedded_at: new Date().toISOString(),
	embedding: vector
});

export const deleteVector = async id => {
	try {
		await es.delete({ index: config.elastic.vectorIndex, id: String(id), refresh: 'wait_for' });
		return 'deleted';
	} catch (err) {
		if (isNotFound(err)) return 'absent';
		throw err;
	}
};

const existingHash = async id => {
	try {
		const res = await es.get({ index: config.elastic.vectorIndex, id: String(id), _source: ['text_hash'] });
		return res._source?.text_hash;
	} catch (err) {
		if (isNotFound(err)) return undefined;
		throw err;
	}
};

/**
 * Idempotent: the same event delivered twice, or an edit that does not change the embedded text
 * (e.g. a poster swap), costs one ES get and no embedding call.
 */
export const syncContentVector = async id => {
	const doc = await (await contentCollection()).findOne({ _id: toObjectId(id) });
	if (!isSearchable(doc)) {
		return { id: String(id), action: await deleteVector(id) };
	}
	const text = buildEmbeddingText(doc);
	const hash = vectorHash(doc, text);
	if ((await existingHash(doc._id)) === hash) {
		return { id: String(id), action: 'unchanged' };
	}
	const [vector] = await embedDocuments([text]);
	await es.index({
		index: config.elastic.vectorIndex,
		id: String(doc._id),
		document: vectorDoc(doc, vector, hash),
		refresh: 'wait_for'
	});
	return { id: String(id), action: 'embedded' };
};

/** Full rebuild / resync: every searchable title, embedded in batches, bulk-written. */
export const backfillAllVectors = async ({ batchSize = 32, onProgress = () => {} } = {}) => {
	const cursor = (await contentCollection()).find({ is_published: 1, is_active: 1, is_archived: { $ne: 1 } });
	let batch = [];
	let total = 0;

	const flush = async () => {
		if (!batch.length) return;
		const texts = batch.map(buildEmbeddingText);
		const vectors = await embedDocuments(texts);
		const operations = batch.flatMap((doc, i) => [
			{ index: { _index: config.elastic.vectorIndex, _id: String(doc._id) } },
			vectorDoc(doc, vectors[i], vectorHash(doc, texts[i]))
		]);
		const res = await es.bulk({ operations, refresh: false });
		if (res.errors) {
			const firstError = res.items.find(item => item.index?.error)?.index?.error;
			throw new Error(`bulk index failed: ${JSON.stringify(firstError)}`);
		}
		total += batch.length;
		onProgress(total);
		batch = [];
	};

	for await (const doc of cursor) {
		batch.push(doc);
		if (batch.length >= batchSize) await flush();
	}
	await flush();
	await es.indices.refresh({ index: config.elastic.vectorIndex });
	return total;
};

/**
 * Same payload contract (v2) as mediadetails-api src/api/services/content-invalidation.service.js,
 * so the worker written here can consume the production topic later without changes.
 */
import { randomUUID } from 'node:crypto';
import { getProducer } from '../../clients/kafka.js';
import { config } from '../../config.js';

export const CONTENT_CHANGE_TYPE = Object.freeze({
	PUBLISHED: 'master.published',
	ARCHIVED: 'master.archived',
	UPDATED: 'content.changed',
	DELETED: 'content.deleted',
	RESYNC: 'content.resync'
});

export const buildContentEvent = (type, masterIds, { resync = false } = {}) => {
	const ids = (Array.isArray(masterIds) ? masterIds : [masterIds]).filter(Boolean).map(String);
	return {
		type,
		masterIds: ids,
		at: new Date().toISOString(),
		source: 'poc-cms',
		v: 2,
		eventId: randomUUID(),
		docs: ids.map(id => ({ c: 'master_detail', id })),
		rows: true,
		resync: resync || type === CONTENT_CHANGE_TYPE.RESYNC
	};
};

/** Fire-and-forget like the production CMS: a broker fault must never fail the CMS write. */
export const emitContentEvent = async (type, masterIds, options) => {
	const event = buildContentEvent(type, masterIds, options);
	try {
		const producer = await getProducer();
		await producer.send({
			topic: config.kafka.contentTopic,
			messages: [{ key: event.masterIds[0] || 'resync', value: JSON.stringify(event) }]
		});
	} catch (err) {
		console.error(`[content-events] emit ${type} failed: ${err.message}`);
	}
	return event;
};

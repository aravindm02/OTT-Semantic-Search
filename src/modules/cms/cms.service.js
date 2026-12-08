/**
 * Stand-in for mediadetails-api: writes master_detail, writes the keyword ES doc synchronously
 * (as createMasterES/updateDocument do), then emits a content event. The vector index is NOT
 * touched here — that is the worker's job, exactly as it will be in production.
 */
import { ObjectId } from 'mongodb';
import { es, isNotFound } from '../../clients/elastic.js';
import { contentCollection } from '../../clients/mongo.js';
import { config } from '../../config.js';
import { toKeywordDoc } from '../content/content.text.js';
import { CONTENT_CHANGE_TYPE, emitContentEvent } from './content-events.js';

const EDITABLE = [
	'title', 'slug', 'description', 'sho_type', 'genres', 'tags', 'cast', 'directors',
	'default_language', 'other_languages', 'release_year', 'age_limit', 'geo_type', 'geo_area', 'poster_url'
];

const pick = body => Object.fromEntries(EDITABLE.filter(k => body[k] !== undefined).map(k => [k, body[k]]));

export const writeKeywordDoc = async doc =>
	es.index({ index: config.elastic.contentIndex, id: String(doc._id), document: toKeywordDoc(doc), refresh: 'wait_for' });

const load = async id => {
	if (!ObjectId.isValid(id)) return null;
	return (await contentCollection()).findOne({ _id: new ObjectId(id) });
};

export const createContent = async body => {
	if (!body.title) throw Object.assign(new Error('title is required'), { status: 400 });
	const doc = {
		...pick(body),
		is_published: body.is_published === 1 ? 1 : 0,
		is_active: 1,
		is_archived: 0,
		created_at: new Date(),
		updated_at: new Date()
	};
	const { insertedId } = await (await contentCollection()).insertOne(doc);
	const saved = { ...doc, _id: insertedId };
	await writeKeywordDoc(saved);
	const event = await emitContentEvent(
		saved.is_published ? CONTENT_CHANGE_TYPE.PUBLISHED : CONTENT_CHANGE_TYPE.UPDATED,
		insertedId
	);
	return { content: saved, event };
};

const updateAndEmit = async (id, set, type) => {
	const existing = await load(id);
	if (!existing) throw Object.assign(new Error('content not found'), { status: 404 });
	const col = await contentCollection();
	await col.updateOne({ _id: existing._id }, { $set: { ...set, updated_at: new Date() } });
	const saved = await col.findOne({ _id: existing._id });
	await writeKeywordDoc(saved);
	const event = await emitContentEvent(type, saved._id);
	return { content: saved, event };
};

export const updateContent = (id, body) => updateAndEmit(id, pick(body), CONTENT_CHANGE_TYPE.UPDATED);
export const publishContent = id => updateAndEmit(id, { is_published: 1 }, CONTENT_CHANGE_TYPE.PUBLISHED);
export const unpublishContent = id => updateAndEmit(id, { is_published: 0 }, CONTENT_CHANGE_TYPE.UPDATED);
export const archiveContent = id => updateAndEmit(id, { is_archived: 1 }, CONTENT_CHANGE_TYPE.ARCHIVED);

export const deleteContent = async id => {
	const existing = await load(id);
	if (!existing) throw Object.assign(new Error('content not found'), { status: 404 });
	await (await contentCollection()).deleteOne({ _id: existing._id });
	await es.delete({ index: config.elastic.contentIndex, id: String(existing._id), refresh: 'wait_for' }).catch(err => {
		if (!isNotFound(err)) throw err;
	});
	const event = await emitContentEvent(CONTENT_CHANGE_TYPE.DELETED, existing._id);
	return { id: String(existing._id), event };
};

export const requestResync = () => emitContentEvent(CONTENT_CHANGE_TYPE.RESYNC, [], { resync: true });

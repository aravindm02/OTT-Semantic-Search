/**
 * Load the sample catalogue into Mongo (master_detail) and the keyword index — the state
 * the OTT platform already has. Vectors are NOT created here: run `npm run backfill` next.
 *   npm run seed            (replaces sample data)
 */
import { es } from '../src/clients/elastic.js';
import { closeMongo, contentCollection } from '../src/clients/mongo.js';
import { config } from '../src/config.js';
import { toKeywordDoc } from '../src/modules/content/content.text.js';
import { ensureContentIndex } from '../src/modules/indexing/indexes.js';
import { sampleContent } from '../src/data/sample-content.js';

const main = async () => {
	await ensureContentIndex({ recreate: true });
	const col = await contentCollection();
	await col.deleteMany({});
	await col.createIndex({ slug: 1 }, { unique: true });
	const now = new Date();
	const { insertedIds } = await col.insertMany(sampleContent.map(doc => ({ ...doc, created_at: now, updated_at: now })));
	const docs = sampleContent.map((doc, i) => ({ ...doc, _id: insertedIds[i] }));

	const operations = docs.flatMap(doc => [
		{ index: { _index: config.elastic.contentIndex, _id: String(doc._id) } },
		toKeywordDoc(doc)
	]);
	const res = await es.bulk({ operations, refresh: true });
	if (res.errors) throw new Error('bulk keyword index failed');
	console.log(`seeded ${docs.length} titles into master_detail and ${config.elastic.contentIndex}`);
};

main()
	.catch(err => {
		console.error(err);
		process.exitCode = 1;
	})
	.finally(closeMongo);

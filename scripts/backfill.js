/**
 * Embed every searchable title into the vector index.
 *   npm run backfill                 (upsert)
 *   npm run backfill -- --recreate   (drop + rebuild; required after changing EMBEDDING_MODEL)
 */
import { closeMongo } from '../src/clients/mongo.js';
import { config } from '../src/config.js';
import { ensureVectorIndex } from '../src/modules/indexing/indexes.js';
import { backfillAllVectors } from '../src/modules/indexing/vector-indexing.service.js';

const main = async () => {
	const recreate = process.argv.includes('--recreate');
	const dims = await ensureVectorIndex({ recreate });
	const started = Date.now();
	const total = await backfillAllVectors({ onProgress: n => process.stdout.write(`\rembedded ${n}`) });
	const secs = (Date.now() - started) / 1000;
	console.log(`\n${total} titles -> ${config.elastic.vectorIndex} (model=${config.ollama.model}, dims=${dims}) in ${secs.toFixed(1)}s`);
};

main()
	.catch(err => {
		console.error(err.message);
		process.exitCode = 1;
	})
	.finally(closeMongo);

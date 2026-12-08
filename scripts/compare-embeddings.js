/**
 * Day 2 lab: see what "similar meaning" looks like as numbers. Needs only Ollama.
 *   npm run embed:compare
 *   EMBEDDING_MODEL=nomic-embed-text npm run embed:compare    (compare models)
 */
import { config } from '../src/config.js';
import { cosineSimilarity, embedDocuments, embedQuery } from '../src/modules/embeddings/embedding.service.js';

const pairs = [
	['police officer investigates a murder', 'a detective solves a homicide case', 'similar'],
	['movies about artificial intelligence', 'a film where a robot becomes self-aware', 'similar'],
	['funny family dinner', 'a hilarious holiday reunion', 'similar'],
	['police officer investigates a murder', 'एक पुलिस इंस्पेक्टर हत्या की जांच करता है', 'cross-lingual'],
	['AI that predicts crime', 'uma inteligência artificial que prevê crimes', 'cross-lingual'],
	['police officer investigates a murder', 'a cooking show about street food', 'unrelated'],
	['cartoon for small kids', 'a violent gangster crime saga', 'unrelated']
];

const main = async () => {
	console.log(`model=${config.ollama.model}\n`);
	for (const [query, doc, label] of pairs) {
		const q = await embedQuery(query);
		const [d] = await embedDocuments([doc]);
		console.log(`${cosineSimilarity(q, d).toFixed(3)}  [${label.padEnd(13)}]  "${query}"  vs  "${doc}"`);
	}
	console.log('\nExpect: similar/cross-lingual clearly above unrelated. The gap matters more than the absolute value.');
};

main().catch(err => {
	console.error(err.message);
	process.exitCode = 1;
});

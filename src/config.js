import 'dotenv/config';

const num = (value, fallback) => {
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : fallback;
};

export const config = Object.freeze({
	port: num(process.env.PORT, 4000),
	mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/ott_poc',
	elastic: {
		host: process.env.ELASTIC_HOST || 'http://localhost:9200',
		contentIndex: process.env.CONTENT_INDEX || 'poc_content',
		vectorIndex: process.env.VECTOR_INDEX || 'poc_content_vectors'
	},
	ollama: {
		url: (process.env.OLLAMA_URL || 'http://localhost:11434').replace(/\/$/, ''),
		model: process.env.EMBEDDING_MODEL || 'bge-m3',
		timeoutMs: num(process.env.EMBEDDING_TIMEOUT_MS, 15000)
	},
	kafka: {
		brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(',').map(b => b.trim()),
		contentTopic: process.env.CONTENT_TOPIC || 'content-invalidation',
		groupId: process.env.KAFKA_GROUP || 'poc-ai-indexer'
	},
	search: {
		semanticK: num(process.env.SEMANTIC_K, 200),
		// ES cosine _score = (1 + cos) / 2, so 0.5 = orthogonal. Candidates below this are noise.
		semanticMinScore: num(process.env.SEMANTIC_MIN_SCORE, 0.55),
		// Keep only candidates within this distance of the best hit (ES score units; 0 = off).
		// bge-m3 rates loosely related catalogue items ~0.70–0.74, so an absolute floor alone lets
		// the whole catalogue through; the gap keeps results to what is close to the best match.
		semanticMaxGap: num(process.env.SEMANTIC_MAX_GAP, 0.08),
		// Added to the semantic score (ES units) of titles in a genre the query asked for ("scary" -> Horror).
		genreBoost: num(process.env.SEMANTIC_GENRE_BOOST, 0.02),
		rrfK: num(process.env.RRF_K, 60),
		maxLimit: 50
	}
});

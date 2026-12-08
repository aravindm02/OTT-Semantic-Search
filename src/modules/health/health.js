import { es } from '../../clients/elastic.js';
import { getDb } from '../../clients/mongo.js';
import { config } from '../../config.js';
import { pingOllama } from '../embeddings/embedding.service.js';

const check = async fn => {
	try {
		return { ok: true, ...(await fn()) };
	} catch (err) {
		return { ok: false, error: err.message };
	}
};

export const healthReport = async () => {
	const [elasticsearch, mongo, ollama, vectorIndex] = await Promise.all([
		check(async () => {
			const info = await es.info();
			return { version: info.version.number };
		}),
		check(async () => {
			await (await getDb()).command({ ping: 1 });
			return {};
		}),
		check(async () => {
			const info = await pingOllama();
			if (!info.modelPulled) throw new Error(`model ${config.ollama.model} not pulled: ollama pull ${config.ollama.model}`);
			return { model: config.ollama.model };
		}),
		check(async () => {
			const { count } = await es.count({ index: config.elastic.vectorIndex });
			return { docs: count };
		})
	]);
	return { ok: [elasticsearch, mongo, ollama, vectorIndex].every(c => c.ok), elasticsearch, mongo, ollama, vectorIndex };
};

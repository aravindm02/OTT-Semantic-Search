/**
 * Local embeddings through Ollama's HTTP API (POST /api/embed). No SDK, no API key, no cost.
 *
 * Some models were trained with task prefixes and lose accuracy without them:
 *   nomic-embed-text  -> "search_query: " / "search_document: "
 *   mxbai-embed-large -> query instruction only
 *   bge-m3            -> no prefix
 */
import { config } from '../../config.js';

export class EmbeddingUnavailableError extends Error {
	constructor(message, cause) {
		super(message);
		this.name = 'EmbeddingUnavailableError';
		this.cause = cause;
	}
}

const PREFIXES = {
	'nomic-embed-text': { query: 'search_query: ', document: 'search_document: ' },
	'mxbai-embed-large': {
		query: 'Represent this sentence for searching relevant passages: ',
		document: ''
	}
};

export const baseModelName = model => String(model).split(':')[0];

export const prefixFor = (model, kind) => PREFIXES[baseModelName(model)]?.[kind] ?? '';

export const withPrefix = (text, kind, model = config.ollama.model) =>
	`${prefixFor(model, kind)}${text}`;

// CPU-friendly: 8 documents per call, each call allowed 4x the query timeout.
const BATCH_SIZE = 8;
const DOCUMENT_TIMEOUT_FACTOR = 4;

const callOllama = async (inputs, timeoutMs = config.ollama.timeoutMs) => {
	let res;
	try {
		res = await fetch(`${config.ollama.url}/api/embed`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ model: config.ollama.model, input: inputs }),
			signal: AbortSignal.timeout(timeoutMs)
		});
	} catch (err) {
		throw new EmbeddingUnavailableError(`Ollama unreachable at ${config.ollama.url}: ${err.message}`, err);
	}
	if (!res.ok) {
		const body = await res.text().catch(() => '');
		throw new EmbeddingUnavailableError(
			`Ollama /api/embed returned ${res.status}: ${body.slice(0, 200)} ` +
				`(is the model pulled? run: ollama pull ${config.ollama.model})`
		);
	}
	const json = await res.json();
	if (!Array.isArray(json.embeddings) || json.embeddings.length !== inputs.length) {
		throw new EmbeddingUnavailableError('Ollama returned an unexpected embeddings payload');
	}
	return json.embeddings;
};

/** Embed catalogue documents in batches. */
export const embedDocuments = async texts => {
	const vectors = [];
	for (let i = 0; i < texts.length; i += BATCH_SIZE) {
		const batch = texts.slice(i, i + BATCH_SIZE).map(t => withPrefix(t, 'document'));
		vectors.push(...(await callOllama(batch, config.ollama.timeoutMs * DOCUMENT_TIMEOUT_FACTOR)));
	}
	return vectors;
};

// Small LRU for query vectors: popular queries repeat a lot on an OTT home screen.
const QUERY_CACHE_MAX = 500;
const queryCache = new Map();

export const embedQuery = async text => {
	const key = text.trim().toLowerCase();
	if (queryCache.has(key)) {
		const hit = queryCache.get(key);
		queryCache.delete(key);
		queryCache.set(key, hit);
		return hit;
	}
	const [vector] = await callOllama([withPrefix(text, 'query')]);
	queryCache.set(key, vector);
	if (queryCache.size > QUERY_CACHE_MAX) queryCache.delete(queryCache.keys().next().value);
	return vector;
};

/** Ask the model for its dimension instead of hard-coding 768/1024. */
// Also the first call after Ollama starts, which loads the model from disk: allow the long timeout.
export const getDimensions = async () =>
	(await callOllama(['dimension probe'], config.ollama.timeoutMs * DOCUMENT_TIMEOUT_FACTOR))[0].length;

export const cosineSimilarity = (a, b) => {
	let dot = 0;
	let na = 0;
	let nb = 0;
	for (let i = 0; i < a.length; i += 1) {
		dot += a[i] * b[i];
		na += a[i] * a[i];
		nb += b[i] * b[i];
	}
	return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
};

export const pingOllama = async () => {
	const res = await fetch(`${config.ollama.url}/api/tags`, { signal: AbortSignal.timeout(3000) });
	if (!res.ok) throw new Error(`status ${res.status}`);
	const { models = [] } = await res.json();
	const names = models.map(m => m.name);
	const pulled = names.some(n => baseModelName(n) === baseModelName(config.ollama.model));
	return { models: names, modelPulled: pulled };
};

/**
 * Two indexes, exactly as planned for production:
 *   CONTENT_INDEX  keyword index — stands in for the existing OTT ES index (owned by
 *                  mediadetails-api in production; the AI work never writes it there).
 *   VECTOR_INDEX   new vector index — owned only by the ai-indexer. Kept separate because
 *                  mediadetails-api rewrites whole documents and would wipe an embedding field.
 */
import { es } from '../../clients/elastic.js';
import { config } from '../../config.js';
import { getDimensions } from '../embeddings/embedding.service.js';

// Same edge-ngram autocomplete analyzer as search-api/src/utils/elastic.settings.js
const contentSettings = {
	analysis: {
		filter: { autocomplete_filter: { type: 'edge_ngram', min_gram: 1, max_gram: 20 } },
		analyzer: {
			autocomplete: { type: 'custom', tokenizer: 'standard', filter: ['lowercase', 'autocomplete_filter'] }
		}
	}
};

// Local single node: a replica can never be assigned, so the index would stay yellow.
const SINGLE_NODE = { number_of_shards: 1, number_of_replicas: 0 };

const autocompleteText ={ type: 'text', analyzer: 'autocomplete', search_analyzer: 'standard' };

const contentMappings = {
	properties: {
		content_id: { type: 'keyword' },
		slug: { type: 'keyword' },
		title: autocompleteText,
		description: { type: 'text', index: false },
		other_languages: { type: 'object', dynamic: true },
		sho_type: { type: 'integer' },
		genres: { ...autocompleteText, fields: { raw: { type: 'keyword' } } },
		tags: autocompleteText,
		cast: autocompleteText,
		directors: autocompleteText,
		default_language: { type: 'keyword' },
		release_year: { type: 'integer' },
		age_limit: { type: 'integer' },
		geo_type: { type: 'integer' },
		geo_area: { properties: { code: { type: 'keyword' }, name: { type: 'keyword' } } },
		is_published: { type: 'integer' },
		is_active: { type: 'integer' },
		is_archived: { type: 'integer' },
		poster_url: { type: 'keyword', index: false }
	}
};

const vectorMappings = dims => ({
	properties: {
		content_id: { type: 'keyword' },
		title: { type: 'keyword', index: false },
		sho_type: { type: 'integer' },
		// copied for kNN pre-filtering (year / language / format / audience); access rules stay on the content index
		release_year: { type: 'integer' },
		default_language: { type: 'keyword' },
		age_limit: { type: 'integer' },
		model: { type: 'keyword' },
		text_hash: { type: 'keyword' },
		embedded_at: { type: 'date' },
		embedding: { type: 'dense_vector', dims, index: true, similarity: 'cosine' }
	}
});

export const ensureContentIndex = async ({ recreate = false } = {}) => {
	const index = config.elastic.contentIndex;
	if (recreate) await es.indices.delete({ index, ignore_unavailable: true });
	if (!(await es.indices.exists({ index }))) {
		await es.indices.create({ index, settings: { ...SINGLE_NODE, ...contentSettings }, mappings: contentMappings });
		console.log(`created keyword index ${index}`);
	}
};

export const ensureVectorIndex = async ({ recreate = false } = {}) => {
	const index = config.elastic.vectorIndex;
	const dims = await getDimensions();
	if (recreate) await es.indices.delete({ index, ignore_unavailable: true });
	if (await es.indices.exists({ index })) {
		const mapping = await es.indices.getMapping({ index });
		const existingDims = Object.values(mapping)[0]?.mappings?.properties?.embedding?.dims;
		if (existingDims && existingDims !== dims) {
			throw new Error(
				`${index} has dims=${existingDims} but ${config.ollama.model} produces ${dims}. ` +
					'A model change needs a full rebuild: npm run backfill -- --recreate'
			);
		}
		return dims;
	}
	await es.indices.create({ index, settings: SINGLE_NODE, mappings: vectorMappings(dims) });
	console.log(`created vector index ${index} (dims=${dims}, model=${config.ollama.model})`);
	return dims;
};

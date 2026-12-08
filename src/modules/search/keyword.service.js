/**
 * Baseline = the current OTT search: cross_fields multi_match with operator AND over
 * title/tags/genres/cast/crew. Kept deliberately faithful so the evaluation compares the AI
 * modes against what viewers get today (long natural-language queries usually return nothing).
 */
import { es } from '../../clients/elastic.js';
import { config } from '../../config.js';
import { buildAccessFilter } from './access-filter.js';

export const KEYWORD_FIELDS = ['title^10', 'genres', 'tags', 'cast^8', 'directors^10', 'default_language'];

export const keywordSearch = async (q, ctx, { size = 100, extraFilters = [] } = {}) => {
	const res = await es.search({
		index: config.elastic.contentIndex,
		size,
		query: {
			bool: {
				must: [
					{
						multi_match: {
							query: q,
							type: 'cross_fields',
							analyzer: 'standard',
							operator: 'and',
							fields: KEYWORD_FIELDS
						}
					}
				],
				filter: [...buildAccessFilter(ctx), ...extraFilters]
			}
		}
	});
	return res.hits.hits.map(h => ({ id: h._id, score: h._score, source: h._source }));
};

/** Fetch allowed documents by id, keeping only those the access filter lets through. */
export const fetchAllowedByIds = async (ids, ctx, extraFilters = []) => {
	if (!ids.length) return new Map();
	const res = await es.search({
		index: config.elastic.contentIndex,
		size: ids.length,
		query: { bool: { filter: [{ ids: { values: ids } }, ...buildAccessFilter(ctx), ...extraFilters] } }
	});
	return new Map(res.hits.hits.map(h => [h._id, h._source]));
};

/**
 * Default catalogue listing (before the viewer types anything). Uses the same access filter as
 * search, so a kids profile or a blocked country never even sees restricted posters.
 */
import { es } from '../../clients/elastic.js';
import { config } from '../../config.js';
import { buildAccessFilter } from './access-filter.js';
import { toCard } from './card.js';

export const browse = async ({ ctx = {}, page = 1, limit = 50, extraFilters = [] }) => {
	const res = await es.search({
		index: config.elastic.contentIndex,
		from: (page - 1) * limit,
		size: limit,
		track_total_hits: true,
		query: { bool: { filter: [...buildAccessFilter(ctx), ...extraFilters] } },
		sort: [{ release_year: { order: 'desc', missing: '_last' } }, { slug: 'asc' }]
	});
	return {
		total: res.hits.total.value,
		page,
		limit,
		results: res.hits.hits.map(h => toCard({ id: h._id, source: h._source }))
	};
};

/**
 * Step 1: kNN on the vector index, PRE-filtered by the parsed query filters (year, format,
 *         language, audience) so a narrow filter never runs out of candidates.
 * Step 2: candidate ids go through the access filter on the keyword index (authoritative rules).
 * Step 3: the relevance cut-off is taken relative to the best ALLOWED hit, so a kids profile or a
 *         year filter is not judged against titles it can never see.
 */
import { es } from '../../clients/elastic.js';
import { config } from '../../config.js';
import { embedQuery } from '../embeddings/embedding.service.js';
import { fetchAllowedByIds } from './keyword.service.js';

export const semanticCandidates = async (q, { k = config.search.semanticK, filter = [] } = {}) => {
	const vector = await embedQuery(q);
	const res = await es.search({
		index: config.elastic.vectorIndex,
		size: k,
		_source: ['content_id'],
		knn: {
			field: 'embedding',
			query_vector: vector,
			k,
			num_candidates: Math.max(k * 2, 100),
			...(filter.length ? { filter } : {})
		}
	});
	return res.hits.hits
		.filter(h => h._score >= config.search.semanticMinScore)
		.map(h => ({ id: h._id, score: h._score }));
};

export const applyRelativeCutoff = (hits, maxGap = config.search.semanticMaxGap) => {
	if (!hits.length || !(maxGap > 0)) return hits;
	const floor = hits[0].score - maxGap;
	return hits.filter(h => h.score >= floor);
};

/** Soft genre preference: a small, explainable nudge — never a filter. */
export const applyGenreBoost = (hits, genres = [], boost = config.search.genreBoost) => {
	if (!genres.length || !(boost > 0)) return hits;
	return hits
		.map(h => (h.source?.genres || []).some(g => genres.includes(g)) ? { ...h, score: h.score + boost, boosted: true } : h)
		.sort((a, b) => b.score - a.score);
};

export const semanticSearch = async (q, ctx, extraFilters = [], { genres = [] } = {}) => {
	const candidates = await semanticCandidates(q, { filter: extraFilters });
	const allowed = await fetchAllowedByIds(candidates.map(c => c.id), ctx, extraFilters);
	const visible = candidates.filter(c => allowed.has(c.id)).map(c => ({ ...c, source: allowed.get(c.id) }));
	return applyRelativeCutoff(applyGenreBoost(visible, genres));
};

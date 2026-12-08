import { config } from '../../config.js';
import { browse } from './browse.service.js';
import { toCard } from './card.js';
import { reciprocalRankFusion } from './hybrid.js';
import { keywordSearch } from './keyword.service.js';
import { buildQueryFilters, describeFilters, parseQuery, RELAX_ORDER } from './query-parser.js';
import { semanticSearch } from './semantic.service.js';

export const SEARCH_MODES = ['keyword', 'semantic', 'hybrid'];

const BROWSE_CAP = 100;

const runMode = async (mode, text, ctx, extraFilters, genres) => {
	if (mode === 'keyword') {
		return (await keywordSearch(text, ctx, { extraFilters })).map(r => toCard(r, { scores: { keyword: r.score } }));
	}
	if (mode === 'semantic') {
		return (await semanticSearch(text, ctx, extraFilters, { genres })).map(r => toCard(r, { scores: { semantic: r.score } }));
	}
	// hybrid: both lists are already access-filtered, so the fused list is too.
	const [keyword, semantic] = await Promise.all([
		keywordSearch(text, ctx, { extraFilters }),
		semanticSearch(text, ctx, extraFilters, { genres })
	]);
	const sources = new Map([...keyword, ...semantic].map(r => [r.id, r.source]));
	return reciprocalRankFusion({ keyword, semantic }, config.search.rrfK).map(f =>
		toCard({ id: f.id, source: sources.get(f.id) }, { scores: { rrf: Number(f.score.toFixed(5)), ranks: f.ranks } })
	);
};

/** Query was only constraints ("movies on 2018"): list what matches, newest first. */
const listOnly = async (ctx, extraFilters) =>
	(await browse({ ctx, limit: BROWSE_CAP, extraFilters })).results;

/**
 * 1. Understand the query: hard filters (year, format, language, kids) + remaining meaning.
 * 2. Search the meaning under those filters (or just list, if nothing is left to search).
 * 3. Nothing found? Relax filters one at a time (year → language → format; never "for kids")
 *    and say so in `understood.relaxed`.
 * 4. AI failure never takes search down: keyword fallback, flagged in `mode_used` / `warning`.
 */
export const search = async ({ q, mode = 'hybrid', ctx = {}, page = 1, limit = 10 }) => {
	const started = Date.now();
	// Keyword mode is the "OTT search today" baseline: raw query, no query understanding.
	const parsed = mode === 'keyword' ? { text: q, filters: {}, genres: [] } : parseQuery(q);
	const filters = { ...parsed.filters };
	if (ctx.shoType) filters.sho_types = [Number(ctx.shoType)]; // explicit tab wins over words
	const { text } = parsed;

	let modeUsed = text ? mode : 'filters-only';
	let warning;
	const relaxed = [];

	const attempt = async active => {
		const extra = buildQueryFilters(active);
		if (!text) return listOnly(ctx, extra);
		try {
			return await runMode(mode, text, ctx, extra, parsed.genres);
		} catch (err) {
			if (mode === 'keyword') throw err;
			console.error(`[search] ${mode} failed, falling back to keyword: ${err.message}`);
			modeUsed = 'keyword-fallback';
			warning = `AI search unavailable (${err.name}): served keyword results`;
			return (await keywordSearch(text, ctx, { extraFilters: extra })).map(r => toCard(r, { scores: { keyword: r.score } }));
		}
	};

	// "Answered" = something matched and, if a genre was asked for, at least one result is in it.
	// "comedy series after 2021" with no comedy in range should relax the year, not show dramas.
	const answered = list =>
		list.length > 0 && (!parsed.genres.length || list.some(r => (r.genres || []).some(g => parsed.genres.includes(g))));

	let active = { ...filters };
	let results = await attempt(active);
	const firstResults = results;
	for (const key of RELAX_ORDER) {
		if (answered(results) || key === 'max_age') break;
		if (active[key] === undefined || (key === 'sho_types' && ctx.shoType)) continue;
		const { [key]: _dropped, ...rest } = active;
		active = rest;
		relaxed.push(key);
		results = await attempt(active);
	}
	// Relaxing did not help either: keep the original, filter-respecting results.
	if (relaxed.length && !answered(results) && firstResults.length) {
		results = firstResults;
		relaxed.length = 0;
	}

	const skip = (page - 1) * limit;
	return {
		query: q,
		understood: {
			text: parsed.text,
			filters,
			genres: parsed.genres,
			// Asked for a genre this profile/country has nothing in (e.g. "scary" on a kids profile).
			genre_unavailable:
				parsed.genres.length > 0 && !results.some(r => (r.genres || []).some(g => parsed.genres.includes(g))),
			labels: describeFilters(filters),
			relaxed,
			relaxed_labels: relaxed.length ? describeFilters(Object.fromEntries(relaxed.map(k => [k, filters[k]]))) : []
		},
		mode_requested: mode,
		mode_used: modeUsed,
		...(warning ? { warning } : {}),
		took_ms: Date.now() - started,
		total: results.length,
		page,
		limit,
		results: results.slice(skip, skip + limit)
	};
};

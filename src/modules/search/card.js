import { posterFor } from '../posters/poster.routes.js';

/** One result/browse card — the shape the UI (and later frontend_v1) renders. */
export const toCard = (item, extra = {}) => {
	const s = item.source || {};
	return {
		id: item.id,
		slug: s.slug,
		title: s.title,
		description: s.description,
		sho_type: s.sho_type,
		genres: s.genres,
		language: s.default_language,
		release_year: s.release_year,
		age_limit: s.age_limit,
		poster: posterFor(s),
		...extra
	};
};

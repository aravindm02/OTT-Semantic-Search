/**
 * Turns a master_detail document into (a) the text we embed and (b) the keyword-index document.
 *
 * Why build the text from Mongo and not from ES: the production ES document carries no description /
 * synopsis — and the story is exactly what semantic search needs.
 */
import { createHash } from 'node:crypto';

export const SHO_TYPE_LABEL = { 1: 'Movie', 2: 'Series', 4: 'Live', 6: 'Micro series', 8: 'Episode' };

const join = list => (Array.isArray(list) ? list.filter(Boolean).join(', ') : list || '');

/** Same visibility rule the existing OTT search applies (published + active + not archived). */
export const isSearchable = doc =>
	Boolean(doc) && doc.is_published === 1 && doc.is_active === 1 && doc.is_archived !== 1;

export const buildEmbeddingText = doc => {
	const translatedTitles = Object.values(doc.other_languages || {})
		.map(l => l?.title)
		.filter(Boolean);
	const lines = [
		`Title: ${doc.title}`,
		translatedTitles.length ? `Also known as: ${translatedTitles.join(', ')}` : '',
		`Type: ${SHO_TYPE_LABEL[doc.sho_type] || 'Content'}`,
		doc.genres?.length ? `Genres: ${join(doc.genres)}` : '',
		doc.default_language ? `Language: ${doc.default_language}` : '',
		doc.release_year ? `Year: ${doc.release_year}` : '',
		doc.cast?.length ? `Cast: ${join(doc.cast)}` : '',
		doc.directors?.length ? `Director: ${join(doc.directors)}` : '',
		doc.tags?.length ? `Themes: ${join(doc.tags)}` : '',
		doc.description ? `Story: ${doc.description}` : ''
	];
	return lines.filter(Boolean).join('\n');
};

/** Re-embed only when the text or the model changes (idempotent re-indexing). */
export const contentHash = (text, model) =>
	createHash('sha256').update(`${model}\n${text}`).digest('hex');

/** Shape of the keyword (existing OTT-style) ES document. */
export const toKeywordDoc = doc => ({
	content_id: String(doc._id),
	slug: doc.slug,
	title: doc.title,
	description: doc.description, // stored for display only — NOT searchable (mirrors production)
	other_languages: doc.other_languages || {},
	sho_type: doc.sho_type,
	genres: doc.genres || [],
	tags: doc.tags || [],
	cast: doc.cast || [],
	directors: doc.directors || [],
	default_language: doc.default_language,
	release_year: doc.release_year,
	age_limit: doc.age_limit,
	geo_type: doc.geo_type ?? 1,
	geo_area: doc.geo_area || [],
	is_published: doc.is_published,
	is_active: doc.is_active,
	is_archived: doc.is_archived ?? 0,
	poster_url: doc.poster_url ?? null // real artwork when present (production); else a generated SVG
});

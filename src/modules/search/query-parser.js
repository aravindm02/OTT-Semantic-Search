/**
 * Query understanding: split a viewer's sentence into HARD filters (year, format, language,
 * audience) and the SOFT meaning that goes to semantic search.
 *
 *   "thriller movies in 2000"      -> text "thriller",  filters { sho_types:[1], year:{gte:2000,lte:2000} }
 *   "comedy series after 2021"     -> text "comedy",    filters { sho_types:[2], year:{gte:2022} }
 *   "movies on 2018"               -> text "",          filters { sho_types:[1], year:{gte:2018,lte:2018} }  (pure listing)
 *   "hindi horror from the 90s"    -> text "horror",    filters { language:"hi", year:{gte:1990,lte:1999} }
 *
 * Why: embeddings capture meaning, not arithmetic — "2000" and "after" are just tokens to them.
 * Rule-based and deterministic (fast, free, testable). A local LLM can replace or back it up later
 * for free-form phrasing; the output contract stays the same.
 */

const CURRENT_YEAR = new Date().getFullYear();
const MIN_YEAR = 1920;
const MAX_YEAR = CURRENT_YEAR + 2;
const RECENT_YEARS = 3;

const LANGUAGES = {
	hindi: 'hi', bollywood: 'hi', telugu: 'te', tollywood: 'te', tamil: 'ta', kollywood: 'ta',
	english: 'en', hollywood: 'en', spanish: 'es', french: 'fr', portuguese: 'pt', brazilian: 'pt',
	malayalam: 'ml', kannada: 'kn', bengali: 'bn', marathi: 'mr', korean: 'ko', japanese: 'ja'
};

const FILLER = new Set([
	'show', 'me', 'i', 'want', 'wanna', 'to', 'watch', 'find', 'give', 'suggest', 'recommend', 'some', 'any',
	'please', 'good', 'best', 'top', 'a', 'an', 'the', 'in', 'on', 'from', 'of', 'year', 'years', 'released',
	'release', 'made', 'during', 'around', 'that', 'were', 'was', 'came', 'out', 'language', 'dubbed', 'and',
	'with', 'for', 'like', 'list', 'all', 'titles', 'title', 'content', 'something', 'stuff', 'films', 'film',
	'movies', 'movie', 'series', 'shows', 'programs', 'can', 'you', 'get', 'see'
]);

const validYear = y => y >= MIN_YEAR && y <= MAX_YEAR;
const fullYear = two => (two <= (CURRENT_YEAR % 100) + 2 ? 2000 + two : 1900 + two);

/** Each rule: regex on the lower-cased query -> mutate filters; the matched text is removed. */
const YEAR_RULES = [
	[/\bbetween\s+(\d{4})\s+(?:and|-|to)\s+(\d{4})\b/, (m, f) => {
		const [a, b] = [Number(m[1]), Number(m[2])].sort((x, y) => x - y);
		if (validYear(a) && validYear(b)) f.year = { gte: a, lte: b };
	}],
	[/\b(\d{4})\s*(?:-|to)\s*(\d{4})\b/, (m, f) => {
		const [a, b] = [Number(m[1]), Number(m[2])].sort((x, y) => x - y);
		if (validYear(a) && validYear(b)) f.year = { gte: a, lte: b };
	}],
	[/\b(?:after)\s+(\d{4})\b/, (m, f) => { if (validYear(+m[1])) f.year = { gte: +m[1] + 1 }; }],
	[/\b(?:since|from)\s+(\d{4})\s+(?:onwards?|on)\b/, (m, f) => { if (validYear(+m[1])) f.year = { gte: +m[1] }; }],
	[/\b(?:since|post)\s+(\d{4})\b/, (m, f) => { if (validYear(+m[1])) f.year = { gte: +m[1] }; }],
	[/\b(?:before|pre)\s+(\d{4})\b/, (m, f) => { if (validYear(+m[1])) f.year = { lte: +m[1] - 1 }; }],
	[/\b(?:until|till|up\s+to)\s+(\d{4})\b/, (m, f) => { if (validYear(+m[1])) f.year = { lte: +m[1] }; }],
	// decades: "2000s", "the 90s", "'90s", "1990's"
	[/\b(\d{3})0'?s\b/, (m, f) => { const y = Number(m[1]) * 10; if (validYear(y)) f.year = { gte: y, lte: y + 9 }; }],
	[/(?:\bthe\s+|')(\d)0'?s\b/, (m, f) => { const y = fullYear(Number(m[1]) * 10); f.year = { gte: y, lte: y + 9 }; }],
	[/\b(\d)0'?s\b/, (m, f) => { const y = fullYear(Number(m[1]) * 10); f.year = { gte: y, lte: y + 9 }; }],
	// single year: "2018", "in 2018", "from 2018", "on 2018", "of 2018"
	[/\b(?:in|on|from|of|year)?\s*(\d{4})\b/, (m, f) => { if (validYear(+m[1])) f.year = { gte: +m[1], lte: +m[1] }; }],
	[/\b(?:latest|newest|new|recent|recently\s+released|this\s+year)\b/, (m, f) => {
		f.year = m[0].includes('this year') ? { gte: CURRENT_YEAR, lte: CURRENT_YEAR } : { gte: CURRENT_YEAR - RECENT_YEARS };
	}]
];

const TYPE_RULES = [
	[/\b(?:micro[\s-]?series|micro[\s-]?dramas?|shorts|short\s+series|bite[\s-]?sized)\b/, 6],
	[/\blive\b(?=\s*(?:tv|streams?|matche?s?|events?|channels?|news|sports|cricket|now|$))(?:\s+(?:tv|streams?|matche?s?|events?|channels?|now))?/, 4],
	[/\b(?:web\s+series|tv\s+series|tv\s+shows?|series|shows)\b|\bshow\b(?!\s+me)/, 2],
	[/\b(?:movies?|films?|cinema|feature\s+films?)\b/, 1]
];

/**
 * Genre/mood words -> catalogue genres. SOFT: used to boost and to judge "did we answer the
 * question", never as a hard filter ("AI that predicts crime" is about AI, not the Crime genre).
 * The words stay in the semantic text too.
 */
const GENRE_WORDS = [
	[/\b(?:scary|horror|spooky|creepy|ghosts?|haunted|frightening|terrifying)\b/, 'Horror'],
	[/\b(?:thrillers?|suspense|suspenseful)\b/, 'Thriller'],
	[/\b(?:comed(?:y|ies)|funny|hilarious|laugh\w*|humou?r|sitcoms?)\b/, 'Comedy'],
	[/\b(?:romance|romantic|love\s+stor(?:y|ies)|rom[\s-]?coms?)\b/, 'Romance'],
	[/\baction\b/, 'Action'],
	[/\b(?:sci[\s-]?fi|science\s+fiction)\b/, 'Sci-Fi'],
	[/\b(?:crime|gangsters?|mafia|heists?)\b/, 'Crime'],
	[/\b(?:myster(?:y|ies)|whodunit|detectives?)\b/, 'Mystery'],
	[/\bdramas?\b/, 'Drama'],
	[/\b(?:documentar(?:y|ies)|docuseries|docu)\b/, 'Documentary'],
	[/\bfamily\b/, 'Family'],
	[/\b(?:fantasy|magic(?:al)?|dragons?)\b/, 'Fantasy'],
	[/\b(?:sports?|cricket|football)\b/, 'Sports'],
	[/\b(?:histor(?:y|ical)|period\s+drama)\b/, 'History'],
	[/\b(?:animated|animation|cartoons?)\b/, 'Animation'],
	[/\b(?:cooking|food)\b/, 'Food'],
	[/\b(?:musicals?|songs?)\b/, 'Music'],
	[/\bwar\b/, 'War'],
	[/\b(?:nature|wildlife)\b/, 'Nature']
];

const KIDS_RULE = /\b(?:for\s+(?:kids|children|toddlers|little\s+ones)|(?:kids|children)'?s?\s+(?:movies?|films?|shows?|series|cartoons?)|cartoons?|toddlers?)\b/;

const tidy = text =>
	text
		.split(/\s+/)
		.map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
		.filter(w => w && !FILLER.has(w))
		.join(' ');

/**
 * @param {string} q raw query
 * @returns {{ text: string, filters: { year?: {gte?: number, lte?: number}, sho_types?: number[],
 *            language?: string, max_age?: number }, genres: string[], matched: string[] }}
 */
export const parseQuery = q => {
	let rest = ` ${String(q).toLowerCase()} `;
	const filters = {};
	const matched = [];
	const take = (re, onMatch) => {
		const m = rest.match(re);
		if (!m) return false;
		onMatch(m);
		matched.push(m[0].trim());
		rest = rest.replace(m[0], ' ');
		return true;
	};

	for (const [re, apply] of YEAR_RULES) {
		if (take(re, m => apply(m, filters))) break;
	}

	// Audience before format: "kids show" is a kids filter AND a series.
	if (KIDS_RULE.test(rest)) {
		filters.max_age = 1;
		matched.push(rest.match(KIDS_RULE)[0].trim());
		// keep the word in the text: "cartoon", "kids" still carry meaning for the embedding
	}

	const types = new Set();
	for (const [re, type] of TYPE_RULES) {
		// "series" must not swallow "micro series" (already handled above)
		while (take(re, () => types.add(type))) {
			/* consume every mention */
		}
	}
	if (types.size) filters.sho_types = [...types].sort();

	for (const [word, code] of Object.entries(LANGUAGES)) {
		if (take(new RegExp(`\\b(?:in\\s+)?${word}\\b`), () => { filters.language = code; })) break;
	}

	const genres = [...new Set(GENRE_WORDS.filter(([re]) => re.test(rest)).map(([, g]) => g))];
	return { text: tidy(rest), filters, genres, matched };
};

/** ES filter clauses for parsed filters. Field names exist on both the content and vector index. */
export const buildQueryFilters = (filters = {}) => {
	const clauses = [];
	if (filters.year) clauses.push({ range: { release_year: filters.year } });
	if (filters.sho_types?.length) clauses.push({ terms: { sho_type: filters.sho_types } });
	if (filters.language) clauses.push({ term: { default_language: filters.language } });
	if (filters.max_age != null) clauses.push({ range: { age_limit: { lte: filters.max_age } } });
	return clauses;
};

/** Order in which constraints are dropped when nothing matches (least to most important). */
export const RELAX_ORDER = ['year', 'language', 'sho_types', 'max_age'];

export const describeFilters = (filters = {}) => {
	const TYPE = { 1: 'Movies', 2: 'Series', 4: 'Live', 6: 'Micro series' };
	const out = [];
	if (filters.sho_types) out.push(filters.sho_types.map(t => TYPE[t]).join(' / '));
	if (filters.year) {
		const { gte, lte } = filters.year;
		out.push(gte && lte ? (gte === lte ? `${gte}` : `${gte}–${lte}`) : gte ? `${gte} or later` : `up to ${lte}`);
	}
	if (filters.language) out.push(`language: ${filters.language}`);
	if (filters.max_age != null) out.push('for kids');
	return out;
};

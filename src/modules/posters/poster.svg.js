/**
 * Offline poster thumbnails (2:3, SVG) drawn from the title's own metadata — no network, no
 * licensed artwork. When a document carries a real `poster_url` (as production content does), the
 * card uses that instead and this generator is never hit.
 */

const PALETTES = {
	Crime: ['#1d2b4f', '#a83246'],
	Thriller: ['#111827', '#7c3aed'],
	Mystery: ['#1e1b4b', '#6d28d9'],
	'Sci-Fi': ['#0f3b57', '#14b8a6'],
	Horror: ['#0b0b0f', '#991b1b'],
	Kids: ['#f59e0b', '#ef4444'],
	Animation: ['#0ea5e9', '#a855f7'],
	Romance: ['#9d174d', '#f472b6'],
	Comedy: ['#ea580c', '#facc15'],
	Documentary: ['#14532d', '#65a30d'],
	Action: ['#7f1d1d', '#f97316'],
	Drama: ['#1e3a8a', '#64748b'],
	History: ['#451a03', '#b45309'],
	Sports: ['#064e3b', '#22c55e'],
	Food: ['#7c2d12', '#fb923c'],
	Family: ['#155e75', '#f9a8d4'],
	Fantasy: ['#312e81', '#22d3ee'],
	News: ['#0c4a6e', '#ef4444'],
	Live: ['#7f1d1d', '#ef4444']
};
const DEFAULT_PALETTE = ['#1f2937', '#475569'];

export const TYPE_LABEL = { 1: 'MOVIE', 2: 'SERIES', 4: 'LIVE', 6: 'MICRO SERIES', 8: 'EPISODE' };
export const AGE_LABEL = { 0: 'U', 1: '7+', 2: '12+', 3: '13+', 4: '16+', 5: '18+' };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

/** Greedy word wrap; SVG text has no automatic wrapping. */
export const wrapTitle = (title, maxChars = 13, maxLines = 4) => {
	const lines = [];
	let line = '';
	for (const word of String(title).split(/\s+/)) {
		if (!line) line = word;
		else if ((line + ' ' + word).length <= maxChars) line += ' ' + word;
		else {
			lines.push(line);
			line = word;
		}
	}
	if (line) lines.push(line);
	if (lines.length > maxLines) {
		lines.length = maxLines;
		lines[maxLines - 1] = lines[maxLines - 1].replace(/.{0,1}$/, '…');
	}
	return lines;
};

const hash = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export const buildPosterSvg = doc => {
	const genre = (doc.genres || []).find(g => PALETTES[g]) || (doc.sho_type === 4 ? 'Live' : null);
	const [from, to] = PALETTES[genre] || DEFAULT_PALETTE;
	const h = hash(doc.slug || doc.title);
	// Deterministic decoration so each poster looks distinct but never changes between loads.
	const circles = [0, 1, 2]
		.map(i => {
			const cx = (h >> (i * 5)) % 300;
			const cy = 60 + ((h >> (i * 7)) % 260);
			const r = 40 + ((h >> (i * 3)) % 90);
			return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" opacity="${0.04 + i * 0.03}"/>`;
		})
		.join('');
	const lines = wrapTitle(doc.title);
	const fontSize = lines.some(l => l.length > 11) ? 30 : 36;
	const startY = 300 - (lines.length - 1) * (fontSize + 4);
	const titleSvg = lines
		.map((l, i) => `<text x="22" y="${startY + i * (fontSize + 4)}" font-size="${fontSize}" font-weight="800" fill="#fff">${esc(l)}</text>`)
		.join('');
	const meta = [TYPE_LABEL[doc.sho_type], doc.release_year, String(doc.default_language || '').toUpperCase()]
		.filter(Boolean)
		.join('  •  ');
	const age = AGE_LABEL[doc.age_limit] ?? '';
	const live = doc.sho_type === 4
		? '<rect x="226" y="18" width="58" height="26" rx="6" fill="#ef4444"/><text x="255" y="37" font-size="14" font-weight="800" fill="#fff" text-anchor="middle">● LIVE</text>'
		: '';
	return `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450" viewBox="0 0 300 450" font-family="Inter, Segoe UI, Arial, sans-serif">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>
<linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0.45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.65"/></linearGradient></defs>
<rect width="300" height="450" fill="url(#g)"/>${circles}<rect width="300" height="450" fill="url(#shade)"/>
<rect x="16" y="18" width="44" height="26" rx="6" fill="#000" opacity="0.55"/><text x="38" y="37" font-size="14" font-weight="700" fill="#fff" text-anchor="middle">${esc(age)}</text>${live}
${titleSvg}
<text x="22" y="395" font-size="13" font-weight="600" fill="#fff" opacity="0.85" letter-spacing="1">${esc(meta)}</text>
<text x="22" y="420" font-size="13" fill="#fff" opacity="0.7">${esc((doc.genres || []).slice(0, 3).join(' · '))}</text>
</svg>`;
};

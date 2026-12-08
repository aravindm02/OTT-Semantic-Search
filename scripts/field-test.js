/**
 * Field test: real-world viewer phrasing through the full pipeline (parse → filter → kNN →
 * access rules → relax). Prints what was understood and the top results with type/year/language
 * so a human can eyeball correctness.
 *   npm run field-test
 *   npm run field-test -- "your own query" "another one"
 * Optional: FIELD_PROFILE=kids FIELD_COUNTRY=BR FIELD_MODE=hybrid
 */
import { closeMongo } from '../src/clients/mongo.js';
import { KIDS_MATURITY } from '../src/modules/search/access-filter.js';
import { search } from '../src/modules/search/search.service.js';

const DEFAULT_QUERIES = [
	'thriller movies in 2000',
	'scary movies',
	'movies on 2018',
	'movies from the 2000s',
	'old movies before 2010',
	'comedy series after 2021',
	'latest sci-fi',
	'hindi thriller',
	'bollywood horror movies',
	'kids movies',
	'cartoons for toddlers',
	'micro series',
	'live cricket',
	'romantic movies in french',
	'action movies in telugu',
	'horror series from 1995',
	'something to watch with family on sunday'
];

const TYPE = { 1: 'Movie', 2: 'Series', 4: 'Live', 6: 'Micro', 8: 'Episode' };
const queries = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_QUERIES;
const profile = process.env.FIELD_PROFILE || 'adult';
const ctx = {
	maturity: profile === 'kids' ? KIDS_MATURITY : 5,
	country: process.env.FIELD_COUNTRY || 'IN'
};
const mode = process.env.FIELD_MODE || 'semantic';

console.log(`profile=${profile} country=${ctx.country} mode=${mode}\n`);
for (const q of queries) {
	const r = await search({ q, mode, ctx, limit: 6 });
	const u = r.understood;
	const understood = [u.text ? `meaning "${u.text}"` : 'no meaning → list by filters', ...u.labels].join(' · ');
	console.log(`▶ ${q}`);
	console.log(`  understood: ${understood}`);
	if (u.relaxed.length) console.log(`  ⚠ nothing matched ${u.relaxed_labels.join(' + ')} → relaxed, showing closest`);
	console.log(`  ${r.total} results · ${r.mode_used} · ${r.took_ms} ms`);
	for (const x of r.results) {
		console.log(`    - ${x.title.padEnd(30)} ${String(TYPE[x.sho_type]).padEnd(7)} ${x.release_year}  ${x.language}  ${(x.genres || []).join('/')}`);
	}
	if (!r.results.length) console.log('    (no results)');
	console.log();
}
await closeMongo();

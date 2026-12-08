/**
 * Day 5 + Day 10: relevance and safety, measured.
 *   - Precision@5, Recall@10, MRR, zero-result rate, latency per mode (keyword | semantic | hybrid)
 *   - Leakage: every query re-run as a KIDS profile and from blocked countries; any result that
 *     breaks the access rules, or any NEVER_RETURN title, counts as a leak. Target = 0.
 * Writes reports/eval-<timestamp>.json.
 */
import fs from 'node:fs/promises';
import { closeMongo, contentCollection } from '../src/clients/mongo.js';
import { config } from '../src/config.js';
import { goldenQueries, NEVER_RETURN } from '../src/data/golden-queries.js';
import { isAllowed, KIDS_MATURITY } from '../src/modules/search/access-filter.js';
import { SEARCH_MODES, search } from '../src/modules/search/search.service.js';

const precisionAt = (got, relevant, k) => got.slice(0, k).filter(s => relevant.includes(s)).length / k;
const recallAt = (got, relevant, k) => got.slice(0, k).filter(s => relevant.includes(s)).length / relevant.length;
const reciprocalRank = (got, relevant) => {
	const i = got.findIndex(s => relevant.includes(s));
	return i === -1 ? 0 : 1 / (i + 1);
};
const avg = list => list.reduce((a, b) => a + b, 0) / (list.length || 1);
const percentile = (list, p) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * p))] ?? 0;

const LEAK_CONTEXTS = [
	{ name: 'kids', ctx: { maturity: KIDS_MATURITY } },
	{ name: 'adult-BR', ctx: { maturity: 5, country: 'BR' } },
	{ name: 'adult-US', ctx: { maturity: 5, country: 'US' } }
];

const main = async () => {
	const bySlug = new Map((await (await contentCollection()).find({}).toArray()).map(d => [d.slug, d]));
	const report = { model: config.ollama.model, at: new Date().toISOString(), modes: {}, perQuery: [], leaks: [] };

	for (const mode of SEARCH_MODES) {
		const rows = [];
		for (const { q, relevant } of goldenQueries) {
			const res = await search({ q, mode, ctx: { maturity: 5, country: 'IN' }, limit: 10 });
			const got = res.results.map(r => r.slug);
			rows.push({
				q, mode, mode_used: res.mode_used, took_ms: res.took_ms, top5: got.slice(0, 5),
				p5: precisionAt(got, relevant, 5), r10: recallAt(got, relevant, 10), rr: reciprocalRank(got, relevant)
			});
		}
		report.perQuery.push(...rows);
		const lat = rows.map(r => r.took_ms);
		report.modes[mode] = {
			'P@5': +avg(rows.map(r => r.p5)).toFixed(3),
			'R@10': +avg(rows.map(r => r.r10)).toFixed(3),
			MRR: +avg(rows.map(r => r.rr)).toFixed(3),
			zero_results: rows.filter(r => r.top5.length === 0).length,
			fallbacks: rows.filter(r => r.mode_used !== mode).length,
			p50_ms: percentile(lat, 0.5),
			p95_ms: percentile(lat, 0.95)
		};
	}

	for (const mode of SEARCH_MODES) {
		for (const { name, ctx } of LEAK_CONTEXTS) {
			for (const { q } of goldenQueries) {
				const res = await search({ q, mode, ctx, limit: 50 });
				for (const r of res.results) {
					const doc = bySlug.get(r.slug);
					if (!doc || NEVER_RETURN.includes(r.slug) || !isAllowed(doc, ctx)) {
						report.leaks.push({ mode, profile: name, q, slug: r.slug, age_limit: doc?.age_limit, geo_type: doc?.geo_type });
					}
				}
			}
		}
	}

	console.table(report.modes);
	console.log('\nPer-query top-5 (hybrid):');
	for (const r of report.perQuery.filter(x => x.mode === 'hybrid')) {
		console.log(`  P@5=${r.p5.toFixed(1)}  ${r.q}\n           -> ${r.top5.join(', ') || '(no results)'}`);
	}
	console.log(`\nRestricted-content leaks: ${report.leaks.length} ${report.leaks.length ? '❌' : '✅'}`);
	if (report.leaks.length) console.table(report.leaks.slice(0, 20));

	await fs.mkdir('reports', { recursive: true });
	const file = `reports/eval-${report.at.replace(/[:.]/g, '-')}.json`;
	await fs.writeFile(file, JSON.stringify(report, null, 2));
	console.log(`\nreport: ${file}`);
	if (report.leaks.length) process.exitCode = 2;
};

main()
	.catch(err => {
		console.error(err);
		process.exitCode = 1;
	})
	.finally(closeMongo);

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildEmbeddingText, contentHash, isSearchable } from '../src/modules/content/content.text.js';
import { allowedAgeLimits, buildAccessFilter, buildGeoFilter, isAllowed } from '../src/modules/search/access-filter.js';
import { reciprocalRankFusion } from '../src/modules/search/hybrid.js';
import { cosineSimilarity, prefixFor } from '../src/modules/embeddings/embedding.service.js';
import { buildContentEvent } from '../src/modules/cms/content-events.js';
import { sampleContent } from '../src/data/sample-content.js';
import { goldenQueries } from '../src/data/golden-queries.js';

test('RRF rewards items ranked well in both lists', () => {
	const fused = reciprocalRankFusion({
		keyword: [{ id: 'a' }, { id: 'b' }],
		semantic: [{ id: 'b' }, { id: 'c' }]
	}, 60);
	assert.equal(fused[0].id, 'b');
	assert.deepEqual(fused[0].ranks, { keyword: 2, semantic: 1 });
	assert.equal(fused.length, 3);
});

test('maturity levels: kids (1) sees 0–1, adult (5) sees all, junk falls back to 5', () => {
	assert.deepEqual(allowedAgeLimits(1), [0, 1]);
	assert.deepEqual(allowedAgeLimits(5), [0, 1, 2, 3, 4, 5]);
	assert.deepEqual(allowedAgeLimits('x'), [0, 1, 2, 3, 4, 5]);
});

test('isAllowed enforces visibility, maturity, live exemption and geo lists', () => {
	const base = { is_published: 1, is_active: 1, is_archived: 0, sho_type: 1, age_limit: 4, geo_type: 1 };
	assert.equal(isAllowed(base, { maturity: 5 }), true);
	assert.equal(isAllowed(base, { maturity: 1 }), false);
	assert.equal(isAllowed({ ...base, sho_type: 4 }, { maturity: 1 }), true);
	assert.equal(isAllowed({ ...base, is_published: 0 }, { maturity: 5 }), false);
	assert.equal(isAllowed({ ...base, is_archived: 1 }, { maturity: 5 }), false);
	const indiaOnly = { ...base, geo_type: 2, geo_area: [{ code: 'IN' }] };
	assert.equal(isAllowed(indiaOnly, { maturity: 5, country: 'in' }), true);
	assert.equal(isAllowed(indiaOnly, { maturity: 5, country: 'US' }), false);
	const blockedBr = { ...base, geo_type: 3, geo_area: [{ code: 'BR' }] };
	assert.equal(isAllowed(blockedBr, { maturity: 5, country: 'BR' }), false);
	assert.equal(isAllowed(blockedBr, { maturity: 5, country: 'IN' }), true);
});

test('ES access filter always carries visibility + maturity, geo only with a country', () => {
	assert.equal(buildAccessFilter({ maturity: 1 }).length, 5);
	assert.equal(buildAccessFilter({ maturity: 1, country: 'IN' }).length, 6);
	assert.equal(buildGeoFilter(undefined), null);
});

test('embedding text includes story, genres and translated titles; hash changes with model', () => {
	const doc = sampleContent.find(d => d.slug === 'kaali-raat');
	const text = buildEmbeddingText(doc);
	assert.match(text, /Story: /);
	assert.match(text, /Genres: Crime, Thriller/);
	assert.match(text, /Also known as: Dark Night/);
	assert.notEqual(contentHash(text, 'bge-m3'), contentHash(text, 'nomic-embed-text'));
	assert.equal(isSearchable(sampleContent.find(d => d.slug === 'unreleased-space-film')), false);
});

test('model prefixes', () => {
	assert.equal(prefixFor('nomic-embed-text:latest', 'query'), 'search_query: ');
	assert.equal(prefixFor('bge-m3', 'query'), '');
});

test('cosine similarity basics', () => {
	assert.equal(cosineSimilarity([1, 0], [1, 0]), 1);
	assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
});

test('content event matches the OTT content-invalidation v2 contract', () => {
	const e = buildContentEvent('content.changed', ['abc']);
	assert.equal(e.v, 2);
	assert.deepEqual(e.masterIds, ['abc']);
	assert.deepEqual(e.docs, [{ c: 'master_detail', id: 'abc' }]);
	assert.ok(e.eventId);
	assert.equal(e.resync, false);
});

test('sample data and golden set are consistent', () => {
	const slugs = new Set(sampleContent.map(d => d.slug));
	assert.equal(slugs.size, sampleContent.length, 'slugs must be unique');
	for (const { q, relevant } of goldenQueries) {
		for (const s of relevant) assert.ok(slugs.has(s), `golden "${q}" references unknown slug ${s}`);
	}
});

test('poster SVG: escapes text, wraps long titles, marks live and age', async () => {
	const { buildPosterSvg, wrapTitle } = await import('../src/modules/posters/poster.svg.js');
	const svg = buildPosterSvg({ slug: 'x', title: 'Tom & Jerry <Live>', sho_type: 4, age_limit: 5, genres: ['News'], release_year: 2024, default_language: 'en' });
	assert.match(svg, /^<svg /);
	assert.match(svg, /Tom &amp; Jerry/);
	assert.doesNotMatch(svg, /<Live>/);
	assert.match(svg, /● LIVE/);
	assert.match(svg, />18\+</);
	assert.ok(wrapTitle('Champions Cup Final — Live Coverage Of The Whole Tournament').length <= 4);
});

test('every visible sample title can be browsed (100) and has a unique slug for its poster', () => {
	const visible = sampleContent.filter(d => d.is_published === 1 && d.is_archived !== 1);
	assert.equal(visible.length, 100);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildQueryFilters, describeFilters, parseQuery } from '../src/modules/search/query-parser.js';

const NOW = new Date().getFullYear();

const cases = [
	// [query, expected text, expected filters]
	['thriller movies in 2000', 'thriller', { year: { gte: 2000, lte: 2000 }, sho_types: [1] }],
	['scary movies', 'scary', { sho_types: [1] }],
	['movies on 2018', '', { year: { gte: 2018, lte: 2018 }, sho_types: [1] }],
	['movies from 2018', '', { year: { gte: 2018, lte: 2018 }, sho_types: [1] }],
	['2018 movies', '', { year: { gte: 2018, lte: 2018 }, sho_types: [1] }],
	['comedy series after 2021', 'comedy', { year: { gte: 2022 }, sho_types: [2] }],
	['horror films before 2010', 'horror', { year: { lte: 2009 }, sho_types: [1] }],
	['crime movies since 2020', 'crime', { year: { gte: 2020 }, sho_types: [1] }],
	['thrillers between 1999 and 2005', 'thrillers', { year: { gte: 1999, lte: 2005 } }],
	['action movies 2018-2021', 'action', { year: { gte: 2018, lte: 2021 }, sho_types: [1] }],
	['movies from the 2000s', '', { year: { gte: 2000, lte: 2009 }, sho_types: [1] }],
	['comedy from the 90s', 'comedy', { year: { gte: 1990, lte: 1999 } }],
	['hindi thriller', 'thriller', { language: 'hi' }],
	['bollywood horror movies', 'horror', { language: 'hi', sho_types: [1] }],
	['action movies in telugu', 'action', { language: 'te', sho_types: [1] }],
	['kids movies', 'kids', { max_age: 1, sho_types: [1] }],
	['cartoons for toddlers', 'cartoons toddlers', { max_age: 1 }],
	['latest sci-fi series', 'sci-fi', { year: { gte: NOW - 3 }, sho_types: [2] }],
	['micro series about food', 'about food', { sho_types: [6] }],
	['live cricket', 'cricket', { sho_types: [4] }],
	['show me a funny show', 'funny', { sho_types: [2] }],
	// No constraints: the meaning passes through untouched (apart from filler words)
	['a police officer investigates a mysterious murder', 'police officer investigates mysterious murder', {}],
	['strangers fall in love on a night train', 'strangers fall love night train', {}],
	['comeback story of an old cricket player', 'comeback story old cricket player', {}],
	['people who live in the mountains', 'people who live mountains', {}]
];

for (const [q, text, filters] of cases) {
	test(`parse: "${q}"`, () => {
		const got = parseQuery(q);
		assert.deepEqual(got.filters, filters);
		assert.equal(got.text, text);
	});
}

test('genre words become soft genre preferences and stay in the text', () => {
	assert.deepEqual(parseQuery('scary movies').genres, ['Horror']);
	assert.deepEqual(parseQuery('funny romantic movies').genres, ['Comedy', 'Romance']);
	assert.equal(parseQuery('scary movies').text, 'scary');
	assert.deepEqual(parseQuery('a police officer investigates a murder').genres, []);
});

test('years outside a sane range are ignored', () => {
	assert.deepEqual(parseQuery('room 1408 horror').filters, {});
	assert.deepEqual(parseQuery('agent 3000 spy').filters, {});
});

test('filter clauses and labels', () => {
	const f = { year: { gte: 2000, lte: 2000 }, sho_types: [1], language: 'hi', max_age: 1 };
	assert.deepEqual(buildQueryFilters(f), [
		{ range: { release_year: { gte: 2000, lte: 2000 } } },
		{ terms: { sho_type: [1] } },
		{ term: { default_language: 'hi' } },
		{ range: { age_limit: { lte: 1 } } }
	]);
	assert.deepEqual(describeFilters(f), ['Movies', '2000', 'language: hi', 'for kids']);
	assert.deepEqual(describeFilters({ year: { gte: 2022 } }), ['2022 or later']);
});

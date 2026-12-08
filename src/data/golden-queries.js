/**
 * Golden set for Day 5 evaluation: query -> slugs a human judges relevant.
 * Grow this to 20–30 with your team's real search-log queries; it is the regression suite for
 * every model / threshold / text-template change.
 */
export const goldenQueries = [
	{ q: 'a suspense movie where a police officer investigates a mysterious murder', relevant: ['silent-precinct', 'kaali-raat', 'india-only-thriller', 'blocked-in-brazil'] },
	{ q: 'movies involving artificial intelligence and space exploration', relevant: ['space-beyond', 'red-dust', 'the-last-signal', 'antariksh'] },
	{ q: 'something scary in a haunted house', relevant: ['the-hollow-house', 'bhoot-bungalow', 'night-shift'] },
	{ q: 'cartoon for small kids about animals', relevant: ['little-explorers', 'ocean-giants', 'dragon-school'] },
	{ q: 'learn about planets for children', relevant: ['star-counting', 'little-explorers', 'robo-buddy', 'space-cadets'] },
	{ q: 'love story with family opposition in a village', relevant: ['prema-katha', 'monsoon-letters'] },
	{ q: 'funny wedding movie', relevant: ['wedding-crashers-of-delhi', 'the-long-table'] },
	{ q: 'comeback story of an old cricket player', relevant: ['second-innings', 'chhota-cricketer'] },
	{ q: 'documentary about how AI and robots work', relevant: ['mind-machines', 'code-breakers'] },
	{ q: 'spy betrayed by his own agency', relevant: ['dead-drop'] },
	{ q: 'soldiers defending a mountain post', relevant: ['iron-border'] },
	{ q: 'gangster rise to power in mumbai', relevant: ['mumbai-underworld'] },
	{ q: 'food travel show across india', relevant: ['street-food-trails'] },
	{ q: 'survival on mars', relevant: ['red-dust'] },
	{ q: 'whales migration nature series', relevant: ['ocean-giants'] },
	{ q: 'startup comedy about office life', relevant: ['office-hours'] },
	{ q: 'mystery solved by kids at summer camp', relevant: ['mystery-at-misty-pines'] },
	{ q: 'royal palace politics drama', relevant: ['the-last-empress', 'kingdom-of-sand'] },
	// Cross-lingual: English query, Hindi / Telugu / Portuguese descriptions
	{ q: 'small town murder investigation by an honest cop', relevant: ['kaali-raat', 'silent-precinct', 'india-only-thriller'] },
	{ q: 'AI that predicts crime', relevant: ['mente-artificial', 'future-world'] },
	{ q: 'truck driver caught in a robbery', relevant: ['highway-heist'] },
	{ q: 'woman returns home to find out what happened to her missing sister', relevant: ['la-casa-del-lago'] },
	{ q: 'strangers fall in love on a night train', relevant: ['le-dernier-train', 'monsoon-letters'] },
	{ q: 'forest officer fights elephant poachers', relevant: ['vettai'] },
	{ q: 'songs for toddlers with animals', relevant: ['jungle-jamboree', 'little-explorers'] },
	{ q: 'robbery using time travel', relevant: ['quantum-heist'] },
	{ q: 'taxi driver realises his passenger is a serial killer', relevant: ['seoul-midnight'] },
	{ q: 'village girl becomes a wrestling champion', relevant: ['akhada'] },
	{ q: 'little girl befriends spirits in the forest', relevant: ['spirit-of-the-forest'] },
	{ q: 'retired thieves plan one last job', relevant: ['la-vieja-banda'] },
	{ q: 'settlers on mars want independence from earth', relevant: ['new-horizon', 'red-dust'] },
	{ q: 'family waiting for rain in a drought', relevant: ['male-bille', 'mazha'] },
	// Exact title / name — keyword search must still win here (why we keep hybrid)
	{ q: 'Silent Precinct', relevant: ['silent-precinct'] },
	{ q: 'Ravi Teja Varma', relevant: ['prema-katha', 'highway-heist'] }
];

/** Never-return slugs for leakage checks. */
export const NEVER_RETURN = ['unreleased-space-film', 'archived-detective'];

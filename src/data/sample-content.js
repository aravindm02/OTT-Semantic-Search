/**
 * Fictional sample catalogue shaped like an OTT master_detail collection (illustrative only — not real
 * titles). Includes cases the access rules must handle:
 *   kids (age_limit 0–1) vs adult (4–5), geo allow/block lists, unpublished and archived titles,
 *   and non-English descriptions to exercise a multilingual model.
 *
 * sho_type: 1 movie, 2 series, 4 live, 6 micro series. age_limit levels 0–5 as in search-api mapper.
 */
import { sampleTitle as t } from './sample-title.js';
import { extraContent } from './sample-content-extra.js';

const baseContent = [
	// ---- Crime / detective / thriller
	t('silent-precinct', 'Silent Precinct', 1, 'en', 4, 2021, ['Crime', 'Thriller'], ['police', 'investigation'], ['Mara Quinn', 'Dev Arora'], ['Lena Hart'],
		'A weary homicide inspector in a rain-soaked port city investigates a string of killings that all point back to her own precinct.'),
	t('the-ninth-witness', 'The Ninth Witness', 1, 'en', 3, 2000, ['Mystery', 'Drama'], ['courtroom', 'whodunit'], ['Paul Okafor', 'Iris Bell'], ['Tomas Grey'],
		'Nine strangers testify about the night a famous pianist vanished from a locked theatre; every account contradicts the last.'),
	t('kaali-raat', 'Kaali Raat', 1, 'hi', 4, 2022, ['Crime', 'Thriller'], ['police', 'small town'], ['Arjun Malhotra', 'Sana Qureshi'], ['Vikram Sethi'],
		'एक ईमानदार पुलिस इंस्पेक्टर एक छोटे शहर में हुई रहस्यमयी हत्या की जांच करता है, जहां हर कोई कुछ छिपा रहा है।',
		{ other_languages: { en: { title: 'Dark Night' } } }),
	t('cold-case-unit', 'Cold Case Unit', 2, 'en', 4, 2020, ['Crime', 'Drama'], ['detectives', 'procedural'], ['Rhea Collins', 'Sam Duarte'], ['Lena Hart'],
		'A small team of detectives reopens unsolved murders from the 1990s, one decades-old mystery per episode.'),
	t('dead-drop', 'Dead Drop', 1, 'en', 5, 2023, ['Action', 'Thriller'], ['spy', 'betrayal'], ['Nikolai Brandt'], ['Ava Stein'],
		'A disavowed intelligence agent has forty-eight hours to clear his name after a handover in Vienna goes violently wrong.'),
	t('mystery-at-misty-pines', 'Mystery at Misty Pines', 2, 'en', 1, 2021, ['Kids', 'Mystery'], ['friendship', 'adventure'], ['June Park'], ['Ollie Fenn'],
		'Four curious kids at a summer camp solve gentle mysteries, from a missing canoe to strange lights over the lake.'),

	// ---- Sci-fi / AI / space
	t('space-beyond', 'Space Beyond', 1, 'en', 2, 2022, ['Sci-Fi', 'Adventure'], ['space', 'exploration'], ['Leah Moreno', 'Kenji Ito'], ['Dario Volpe'],
		'The crew of a deep-space survey ship relies on its onboard artificial intelligence to chart a path through an uncharted nebula.'),
	t('future-world', 'Future World', 2, 'en', 3, 2023, ['Sci-Fi', 'Drama'], ['artificial intelligence', 'society'], ['Noor Haddad'], ['Ben Archer'],
		'In 2070, an AI system runs the city of New Meridian; a young engineer discovers it has begun making choices nobody programmed.'),
	t('the-last-signal', 'The Last Signal', 1, 'en', 3, 2020, ['Sci-Fi', 'Thriller'], ['first contact', 'astronomy'], ['Clara Voss'], ['Hugo Lind'],
		'A radio astronomer decodes a repeating signal from a dying star and realises it is a warning, not a greeting.'),
	t('red-dust', 'Red Dust', 1, 'en', 2, 2018, ['Sci-Fi', 'Survival'], ['mars', 'colony'], ['Owen Price', 'Mei Lin'], ['Dario Volpe'],
		'Stranded after a dust storm wrecks their habitat, three colonists on Mars must walk 300 kilometres to the only working rover.'),
	t('robo-buddy', 'Robo Buddy', 1, 'en', 0, 2021, ['Kids', 'Animation', 'Sci-Fi'], ['robot', 'friendship'], ['Voice: Tia Brooks'], ['Mia Santos'],
		'A lonely boy builds a clumsy robot from scrap; together they enter the town science fair and learn what friendship means.'),
	t('mente-artificial', 'Mente Artificial', 2, 'pt', 4, 2022, ['Sci-Fi', 'Thriller'], ['inteligência artificial', 'tecnologia'], ['Lucas Prado', 'Bia Torres'], ['Rafael Nunes'],
		'Uma startup em São Paulo cria uma inteligência artificial capaz de prever crimes, mas logo ela começa a manipular as próprias previsões.',
		{ other_languages: { en: { title: 'Artificial Mind' } } }),
	t('antariksh', 'Antariksh', 1, 'hi', 2, 2023, ['Sci-Fi', 'Drama'], ['space', 'isro', 'family'], ['Kabir Rao', 'Meera Iyer'], ['Anil Desai'],
		'एक युवा वैज्ञानिक भारत के पहले मानव अंतरिक्ष मिशन के लिए अपने सपनों और परिवार के बीच संतुलन बनाती है।',
		{ other_languages: { en: { title: 'Space' } } }),

	// ---- Romance / family / drama
	t('monsoon-letters', 'Monsoon Letters', 1, 'en', 2, 2019, ['Romance', 'Drama'], ['letters', 'long distance'], ['Ana Ruiz', 'Rohan Kapoor'], ['Sofia Marin'],
		'Two strangers fall in love through letters misdelivered during a monsoon season in Goa.'),
	t('prema-katha', 'Prema Katha', 1, 'te', 2, 2021, ['Romance', 'Family'], ['village', 'wedding'], ['Ravi Teja Varma', 'Lakshmi Rao'], ['Srinivas K'],
		'ఒక పల్లెటూరి యువకుడు నగరం నుండి వచ్చిన అమ్మాయిని ప్రేమిస్తాడు, కానీ రెండు కుటుంబాల మధ్య పాత గొడవ అడ్డుగా ఉంటుంది.',
		{ other_languages: { en: { title: 'Love Story' } } }),
	t('the-long-table', 'The Long Table', 1, 'en', 1, 1999, ['Family', 'Comedy'], ['food', 'reunion'], ['Greta Holm'], ['Pierre Lafont'],
		'Three generations of a chaotic family gather for one disastrous, hilarious holiday dinner.'),
	t('second-innings', 'Second Innings', 1, 'hi', 2, 2018, ['Sports', 'Drama'], ['cricket', 'comeback'], ['Aditya Singh'], ['Vikram Sethi'],
		'A forgotten fast bowler, now forty, trains a team of village teenagers for a national cricket tournament.'),
	t('after-the-rain', 'After the Rain', 2, 'en', 3, 2021, ['Drama'], ['grief', 'healing'], ['Iris Bell', 'Marco Ruiz'], ['Sofia Marin'],
		'After a flood destroys their town, neighbours who never spoke must rebuild together.'),

	// ---- Horror
	t('the-hollow-house', 'The Hollow House', 1, 'en', 5, 2022, ['Horror'], ['haunted house', 'possession'], ['Eva Lund'], ['Hugo Lind'],
		'A family moves into a remote farmhouse where the walls whisper the names of children who disappeared a century ago.'),
	t('night-shift', 'Night Shift', 6, 'en', 4, 2023, ['Horror', 'Thriller'], ['hospital', 'ghost'], ['Tara Gill'], ['Ava Stein'],
		'In bite-sized episodes, a nurse on the graveyard shift realises one of her patients died years ago.'),
	t('bhoot-bungalow', 'Bhoot Bungalow', 1, 'hi', 3, 2005, ['Horror', 'Comedy'], ['ghost', 'friends'], ['Rajat Bose', 'Pooja Nair'], ['Anil Desai'],
		'चार दोस्त एक पुराने बंगले में रात बिताने की शर्त लगाते हैं, जहां एक मज़ाकिया भूत उनका इंतज़ार कर रहा है।',
		{ other_languages: { en: { title: 'Ghost Bungalow' } } }),

	// ---- Comedy
	t('office-hours', 'Office Hours', 2, 'en', 2, 2020, ['Comedy'], ['workplace', 'satire'], ['Dan Wright', 'Priya Shah'], ['Ben Archer'],
		'A failing startup with eight employees and one coffee machine tries to look like a unicorn for investor day.'),
	t('wedding-crashers-of-delhi', 'Shaadi Mein Zaroor Aana', 1, 'hi', 2, 2021, ['Comedy', 'Romance'], ['wedding', 'family'], ['Kunal Mehra', 'Ishita Roy'], ['Neha Kaul'],
		'Two rival wedding planners are hired for the same lavish Delhi wedding and must pretend to work together.'),
	t('stand-up-sundays', 'Stand-up Sundays', 6, 'en', 4, 2023, ['Comedy'], ['stand-up', 'short'], ['Various'], ['Priya Shah'],
		'Five-minute sets from new comedians performing in a tiny Mumbai club.'),

	// ---- Action / war / history
	t('iron-border', 'Iron Border', 1, 'en', 4, 2008, ['Action', 'War'], ['soldiers', 'mountains'], ['Kabir Rao', 'Nikolai Brandt'], ['Anil Desai'],
		'A stranded patrol defends a snowbound mountain post for three days against overwhelming odds.'),
	t('the-last-empress', 'The Last Empress', 2, 'en', 3, 2022, ['History', 'Drama'], ['royalty', 'politics'], ['Mei Lin', 'Paul Okafor'], ['Tomas Grey'],
		'The rise and fall of a young empress who outmanoeuvres her court during the final years of a dynasty.'),
	t('highway-heist', 'Highway Heist', 1, 'te', 4, 2023, ['Action', 'Crime'], ['heist', 'truck'], ['Ravi Teja Varma'], ['Srinivas K'],
		'ఒక ట్రక్ డ్రైవర్ అనుకోకుండా ఒక పెద్ద దోపిడీలో చిక్కుకుంటాడు మరియు పోలీసుల నుండి తప్పించుకోవాలి.',
		{ other_languages: { en: { title: 'Highway Heist' } } }),

	// ---- Kids / animation / education
	t('little-explorers', 'Little Explorers', 2, 'en', 0, 2022, ['Kids', 'Education'], ['animals', 'nature'], ['Voice: Tia Brooks'], ['Mia Santos'],
		'Two animated siblings travel the world to meet animals and learn how they live, one habitat per episode.'),
	t('dragon-school', 'Dragon School', 2, 'en', 1, 2021, ['Kids', 'Fantasy', 'Animation'], ['dragons', 'magic'], ['Voice: Leo Grant'], ['Ollie Fenn'],
		'A shy young dragon starts at a school for magical creatures and learns to breathe fire without burning the library.'),
	t('star-counting', 'Star Counting', 1, 'en', 0, 2020, ['Kids', 'Education', 'Sci-Fi'], ['space', 'planets'], ['Voice: Tia Brooks'], ['Mia Santos'],
		'A gentle animated journey through the solar system for young children, narrated by a friendly comet.'),
	t('chhota-cricketer', 'Chhota Cricketer', 1, 'hi', 0, 2022, ['Kids', 'Sports'], ['cricket', 'school'], ['Aarav Jain'], ['Neha Kaul'],
		'एक नन्हा लड़का अपनी स्कूल टीम को क्रिकेट टूर्नामेंट जिताने का सपना देखता है।',
		{ other_languages: { en: { title: 'Little Cricketer' } } }),

	// ---- Documentary / lifestyle
	t('ocean-giants', 'Ocean Giants', 2, 'en', 0, 2021, ['Documentary', 'Nature'], ['whales', 'ocean'], ['Narrator: Ruth Adeyemi'], ['Jon Fisk'],
		'Follow humpback and blue whales across their epic migrations, filmed over three years.'),
	t('street-food-trails', 'Street Food Trails', 2, 'en', 1, 2022, ['Documentary', 'Food', 'Travel'], ['street food', 'india'], ['Host: Karan Bhatia'], ['Jon Fisk'],
		'A chef travels from Amritsar to Chennai tasting the street food that defines each city.'),
	t('code-breakers', 'Code Breakers', 1, 'en', 2, 2001, ['Documentary', 'History'], ['cryptography', 'world war'], ['Narrator: Ruth Adeyemi'], ['Tomas Grey'],
		'How a team of mathematicians cracked wartime ciphers and laid the foundations of modern computing.'),
	t('mind-machines', 'Mind Machines', 2, 'en', 2, 2023, ['Documentary', 'Technology'], ['artificial intelligence', 'robotics'], ['Host: Noor Haddad'], ['Ben Archer'],
		'Researchers explain how machine learning works and where artificial intelligence is heading, from chatbots to self-driving cars.'),

	// ---- Live (age-exempt)
	t('live-cricket-final', 'Champions Cup Final — Live', 4, 'en', 2, 2024, ['Sports', 'Live'], ['cricket', 'final'], [], [],
		'Live coverage of the Champions Cup cricket final with expert commentary.'),

	// ---- More formats and languages
	t('chef-on-wheels', 'Chef on Wheels', 6, 'en', 1, 2024, ['Food', 'Comedy'], ['food truck', 'short'], ['Karan Bhatia'], ['Priya Shah'],
		'Two-minute episodes: a clumsy chef drives his food truck across the country and cooks one local dish in every town.'),
	t('two-minute-thrillers', 'Two Minute Thrillers', 6, 'en', 4, 2024, ['Thriller', 'Mystery'], ['twist', 'short'], ['Tara Gill', 'Sam Duarte'], ['Ava Stein'],
		'Bite-sized suspense stories, each ending with a twist you will not see coming.'),
	t('la-casa-del-lago', 'La Casa del Lago', 2, 'es', 3, 2022, ['Mystery', 'Drama'], ['missing sister', 'small town'], ['Lucía Vega', 'Diego Ortiz'], ['Carmen Ruiz'],
		'Una escritora regresa a la casa junto al lago donde desapareció su hermana hace veinte años y descubre que todo el pueblo guarda un secreto.',
		{ other_languages: { en: { title: 'The Lake House' } } }),
	t('le-dernier-train', 'Le Dernier Train', 1, 'fr', 2, 2021, ['Romance', 'Drama'], ['train', 'night'], ['Camille Durand', 'Hugo Martin'], ['Pierre Lafont'],
		'Deux inconnus se rencontrent dans le dernier train de nuit entre Paris et Nice et tombent amoureux avant l\'aube.',
		{ other_languages: { en: { title: 'The Last Train' } } }),
	t('vettai', 'Vettai', 1, 'ta', 4, 2023, ['Action', 'Crime'], ['forest', 'poachers'], ['Surya Prakash'], ['Mani Ratnavel'],
		'ஒரு நேர்மையான வன அதிகாரி, யானைகளைக் கொல்லும் வேட்டைக்காரர் கும்பலைத் தனியாக எதிர்கொள்கிறார்.',
		{ other_languages: { en: { title: 'The Hunt' } } }),
	t('jungle-jamboree', 'Jungle Jamboree', 2, 'en', 0, 2023, ['Kids', 'Music', 'Animation'], ['songs', 'animals'], ['Voice: Leo Grant'], ['Mia Santos'],
		'Singing animals in the jungle teach toddlers colours, numbers and sharing, with a new song every episode.'),
	t('mountain-monks', 'Mountain Monks', 1, 'en', 0, 2020, ['Documentary', 'Travel'], ['himalaya', 'spirituality'], ['Narrator: Ruth Adeyemi'], ['Jon Fisk'],
		'A quiet year inside a Himalayan monastery, following young monks through winter snow, study and festival.'),
	t('quantum-heist', 'Quantum Heist', 1, 'en', 3, 2024, ['Sci-Fi', 'Action'], ['time travel', 'heist'], ['Kenji Ito', 'Noor Haddad'], ['Dario Volpe'],
		'A crew of thieves uses a stolen time machine to rob the same bank vault five minutes before it is built.'),
	t('live-news-tonight', 'OTT News Tonight — Live', 4, 'en', 3, 2024, ['News', 'Live'], ['current affairs'], ['Anchor: Meera Iyer'], [],
		'Live evening news bulletin with headlines, weather and sports.'),
	t('us-only-sitcom', 'Apartment 4B', 2, 'en', 2, 2022, ['Comedy'], ['roommates', 'sitcom'], ['Dan Wright', 'Greta Holm'], ['Ben Archer'],
		'Four mismatched roommates in a tiny New York apartment. (Licensed for the USA only.)',
		{ geo_type: 2, geo_area: [{ code: 'US', name: 'United States' }] }),
	t('midnight-motel', 'Midnight Motel', 1, 'en', 5, 2023, ['Horror', 'Thriller'], ['slasher', 'road trip'], ['Eva Lund', 'Owen Price'], ['Hugo Lind'],
		'Stranded travellers at a roadside motel are hunted one by one by a masked killer. (Adults only.)'),

	// ---- Access-rule test fixtures
	t('mumbai-underworld', 'Mumbai Underworld', 2, 'hi', 5, 2022, ['Crime', 'Drama'], ['gangster', 'mafia'], ['Arjun Malhotra'], ['Vikram Sethi'],
		'मुंबई के अंडरवर्ल्ड में एक युवा अपराधी का उदय, सत्ता, धोखा और हिंसा की कहानी।',
		{ other_languages: { en: { title: 'Mumbai Underworld' } } }),
	t('india-only-thriller', 'Border Line', 1, 'hi', 3, 2023, ['Thriller'], ['police', 'border'], ['Kabir Rao'], ['Anil Desai'],
		'An officer at a remote border checkpoint uncovers a smuggling ring run by his own colleagues. (Licensed for India only.)',
		{ geo_type: 2, geo_area: [{ code: 'IN', name: 'India' }] }),
	t('blocked-in-brazil', 'Neon Nights', 1, 'en', 4, 2000, ['Crime', 'Thriller'], ['nightclub', 'detective'], ['Sam Duarte'], ['Ava Stein'],
		'A private detective searches a neon-lit city for a missing singer. (Blocked in Brazil.)',
		{ geo_type: 3, geo_area: [{ code: 'BR', name: 'Brazil' }] }),
	t('unreleased-space-film', 'Orbit Zero', 1, 'en', 2, 2025, ['Sci-Fi'], ['space', 'artificial intelligence'], ['Leah Moreno'], ['Dario Volpe'],
		'An AI pilot must decide whether to save its crew or the space station. (Unpublished — must never appear.)',
		{ is_published: 0 }),
	t('archived-detective', 'Old Precinct', 1, 'en', 3, 2015, ['Crime'], ['detective', 'murder'], ['Paul Okafor'], ['Lena Hart'],
		'A retired detective revisits the murder that ended his career. (Archived — must never appear.)',
		{ is_archived: 1 })
];

/** 50 base + 50 extra visible titles, plus 2 hidden fixtures (unpublished, archived). */
export const sampleContent = [...baseContent, ...extraContent];

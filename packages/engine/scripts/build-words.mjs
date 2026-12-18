// Builds the word lists every game uses from SCOWL (via the MIT-licensed
// `wordlist-english` package). SCOWL tiers: 10 = most common ... 70 = obscure.
// Output goes to packages/engine/data/*.json (generated, not committed).
import wordlist from 'wordlist-english';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'data');
const TIERS = [10, 20, 35, 40, 50, 55, 60, 70];

const blocklist = new Set(
	readFileSync(join(here, 'blocklist.txt'), 'utf8')
		.split(/\r?\n/)
		.map((s) => s.trim().toLowerCase())
		.filter((s) => s && !s.startsWith('#'))
);

function collect(maxTier, dialects) {
	const set = new Set();
	for (const d of dialects) {
		for (const t of TIERS) {
			if (t > maxTier) break;
			for (const w of wordlist[`${d}/${t}`] ?? []) set.add(w);
		}
	}
	return [...set].filter((w) => /^[a-z]+$/.test(w) && !blocklist.has(w)).sort();
}

const US = ['english', 'english/american'];
const ALL = ['english', 'english/american', 'english/british', 'english/canadian', 'english/australian'];

const common = collect(20, US); // everyday words: daily answers
const familiar = collect(35, US); // words most players know: these decide which boards are made
const everything = collect(70, ALL); // anything real: accepted in every word game

const isPluralish = (w) => w.endsWith('s') && !w.endsWith('ss');

const fiverAnswers = common.filter((w) => w.length === 5 && !isPluralish(w));
const fiverGuesses = [...new Set([...everything.filter((w) => w.length === 5), ...fiverAnswers])].sort();
const wheelWords = familiar.filter((w) => w.length >= 4 && new Set(w).size <= 7);
// No "s" in the letter set, otherwise plurals inflate every puzzle.
const wheelPangrams = common.filter((w) => new Set(w).size === 7 && !w.includes('s'));
// Four Sides: a letter can't follow itself (both would be on one side), so drop words with doubles.
const noDoubles = (w) => !/(.)\1/.test(w);
const sidesWords = familiar.filter((w) => w.length >= 3 && noDoubles(w));
// Everyday words the daily two-word solution is built from.
const sidesSeeds = common.filter((w) => w.length >= 5 && w.length <= 10 && noDoubles(w));

mkdirSync(outDir, { recursive: true });
const write = (name, list) => {
	writeFileSync(join(outDir, `${name}.json`), JSON.stringify(list));
	console.log(`${name.padEnd(16)} ${String(list.length).padStart(6)} words`);
};
write('fiver-answers', fiverAnswers);
write('fiver-guesses', fiverGuesses);
write('wheel-words', wheelWords);
write('wheel-pangrams', wheelPangrams);
write('sides-words', sidesWords);
write('sides-seeds', sidesSeeds);
// Every word a player may enter in Wordwheel, Four Sides and Weave.
write('dictionary', everything.filter((w) => w.length >= 3));

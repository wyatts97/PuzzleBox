// Builds the Pocket Crossword's answers from the clue bank
// (bank/crossword-clues.txt), and checks every clue on the way. Scores come from the
// Crossword Nexus Collaborative Word List (MIT): the generator prefers livelier answers.
//
// Sources are downloaded once into packages/engine/.cache/ (not committed).
// Output: packages/engine/data/pocket-words.json as [answer, score, clue][].
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const cacheDir = join(here, '..', '.cache');
const outDir = join(here, '..', 'data');

export const SOURCES = {
	words: {
		file: 'xwordlist.dict',
		url: 'https://raw.githubusercontent.com/Crossword-Nexus/collaborative-word-list/main/xwordlist.dict'
	},
	wordnet: {
		file: 'english-wordnet-2026.xml.gz',
		url: 'https://github.com/globalwordnet/english-wordnet/releases/download/2026-edition/english-wordnet-2026.xml.gz'
	}
};

const MAX_CLUE = 72;
/** Every answer in the bank was chosen on purpose, so none counts as poor fill whatever the list says. */
const MIN_SCORE = 60;

export async function fetchCached({ file, url }) {
	const path = join(cacheDir, file);
	if (!existsSync(path)) {
		mkdirSync(cacheDir, { recursive: true });
		console.log(`downloading ${url}`);
		const res = await fetch(url);
		if (!res.ok) throw new Error(`${url}: ${res.status} ${res.statusText}`);
		writeFileSync(path, Buffer.from(await res.arrayBuffer()));
	}
	return readFileSync(path);
}

/** True if the clue gives the answer away: the word itself, or one that starts the same way. */
function leaks(clue, answer) {
	const words = clue.toLowerCase().match(/[a-z]+/g) ?? [];
	return words.some((w) => w === answer || (answer.length >= 4 && w.startsWith(answer.slice(0, 4))) || (w.length >= 4 && answer.startsWith(w)));
}

const curly = (s) => s.replace(/(^|[\s(])"/g, '$1“').replace(/"/g, '”').replace(/'/g, '’');

export async function buildCrossword() {
	const blocklist = new Set(readFileSync(join(here, 'blocklist.txt'), 'utf8').split(/\r?\n/).map((s) => s.trim().toLowerCase()));
	const scores = new Map();
	for (const line of (await fetchCached(SOURCES.words)).toString('utf8').split(/\r?\n/)) {
		const [word, score] = line.split(';');
		scores.set(word.toLowerCase(), Number(score));
	}

	const clues = new Map();
	const problems = [];
	for (const raw of readFileSync(join(here, '..', 'bank', 'crossword-clues.txt'), 'utf8').split(/\r?\n/)) {
		const line = raw.trim();
		if (!line || line.startsWith('#')) continue;
		const [, answer, clue] = /^([a-z]{3,5}): (.+)$/.exec(line) ?? [];
		if (!answer) problems.push(`can't read "${line}"`);
		else if (clues.has(answer)) problems.push(`${answer} is listed twice`);
		else if (blocklist.has(answer)) problems.push(`${answer} is on the blocklist`);
		else if (clue.length > MAX_CLUE) problems.push(`${answer}: longer than ${MAX_CLUE} characters`);
		else if (leaks(clue, answer)) problems.push(`${answer}: "${clue}" gives it away`);
		else clues.set(answer, curly(clue));
	}
	if (problems.length) throw new Error(`crossword-clues.txt:\n  ${problems.join('\n  ')}`);

	const out = [...clues].map(([word, clue]) => [word, Math.max(MIN_SCORE, scores.get(word) ?? 0), clue]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
	mkdirSync(outDir, { recursive: true });
	writeFileSync(join(outDir, 'pocket-words.json'), JSON.stringify(out));
	const byLen = [3, 4, 5].map((n) => `${n}:${out.filter((e) => e[0].length === n).length}`).join(' ');
	console.log(`${'pocket-words'.padEnd(16)} ${String(out.length).padStart(6)} words (${byLen})`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await buildCrossword();

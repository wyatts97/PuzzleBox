// Builds the Pocket Crossword answer list: short answers from the Crossword
// Nexus Collaborative Word List (MIT), each clued with a definition from Open
// English WordNet (CC BY 4.0). Only words that have a usable definition are kept.
//
// Sources are downloaded once into packages/engine/.cache/ (not committed).
// Output: packages/engine/data/pocket-words.json as [answer, score, clue][].
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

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

const MIN_LEN = 3;
const MAX_LEN = 5;
/** Collaborative Word List scores run 0-100; 50 and up is "fine fill". */
const MIN_SCORE = 50;
const MAX_CLUE = 72;
/** Senses whose definition says the word is a slur or crude are never used. */
const UNSAFE = /\b(offensive|obscene|vulgar|disparaging|derogatory|slur|contemptuous|ethnic|street name)\b/i;
const POS_ORDER = ['n', 'v', 'a', 's', 'r'];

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

const unescape = (s) =>
	s
		.replace(/&apos;/g, "'")
		.replace(/&quot;/g, '"')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&');

/** lemma key (A-Z only) -> list of { form, synsets } in file order. */
function parseWordnet(xml) {
	const defs = new Map();
	for (const m of xml.matchAll(/<Synset id="([^"]+)"[^>]*>\s*<Definition>([^<]*)<\/Definition>/g)) defs.set(m[1], unescape(m[2]));

	const entries = new Map();
	for (const m of xml.matchAll(/<LexicalEntry [^>]*>([\s\S]*?)<\/LexicalEntry>/g)) {
		const lemma = /<Lemma writtenForm="([^"]*)" partOfSpeech="([^"]*)"/.exec(m[1]);
		if (!lemma) continue;
		const pos = lemma[2];
		const form = unescape(lemma[1]);
		if (!/^[A-Za-z][A-Za-z ]*$/.test(form)) continue; // letters and spaces only: no hyphens, digits or apostrophes
		const key = form.replace(/ /g, '').toUpperCase();
		if (key.length < MIN_LEN || key.length > MAX_LEN) continue;
		const synsets = [...m[1].matchAll(/<Sense [^>]*synset="([^"]+)"/g)].map((s) => s[1]);
		const list = entries.get(key) ?? [];
		list.push({ form, pos, synsets });
		entries.set(key, list);
	}
	return { defs, entries };
}

/** True if the clue would give the answer away. */
function leaks(clue, form) {
	const words = clue.toLowerCase().match(/[a-z]+/g) ?? [];
	return form
		.toLowerCase()
		.split(' ')
		.some((part) => {
			const stem = part.length >= 4 ? part.slice(0, 4) : part;
			return words.some((w) => w === part || (part.length >= 4 && w.startsWith(stem)));
		});
}

/** Natural places to cut a long definition: "Feline mammal usually having thick soft fur..." -> "Feline mammal". */
// Asides can go early ("Feline mammal"); cutting a defining clause ("The side of something | that ...")
// needs a longer head or the clue turns vague.
const SOFT_CUTS = [', ', ': ', ' (', ' especially ', ' usually ', ' typically ', ' often '];
const HARD_CUTS = [' with ', ' that ', ' which ', ' located ', ' found ', ' consisting ', ' used '];
const DANGLING = /\s+(and|or|of|a|an|the|to|in|on|for|by|as|associated|related|connected|combined|filled|covered|made)$/i;

function tidy(def) {
	let d = def.replace(/^\([^)]*\)\s*/, ''); // leading usage notes like "(usually followed by 'to')"
	d = d.split(';')[0].trim().replace(/\s+/g, ' ');
	if (d.length > 48) {
		const at = [...SOFT_CUTS.map((c) => [c, 10]), ...HARD_CUTS.map((c) => [c, 24])]
			.map(([c, min]) => {
				for (let i = d.indexOf(c); i !== -1; i = d.indexOf(c, i + 1)) if (i >= min) return i;
				return -1;
			})
			.filter((i) => i !== -1);
		if (at.length) d = d.slice(0, Math.min(...at));
	}
	d = d.replace(DANGLING, '').replace(/[,:]$/, '');
	return d.charAt(0).toUpperCase() + d.slice(1);
}

/** Picks the earliest (most common) sense with a short, safe, non-leaking definition. */
function clueFor(candidates, defs) {
	// Entries come alphabetically by part of speech; prefer the everyday reading (noun, then verb, ...).
	// Within one part of speech, plain words beat names, and names beat abbreviations ("cat" before "CAT").
	const caseRank = (f) => (f === f.toLowerCase() ? 0 : f === f.toUpperCase() ? 2 : 1);
	const rank = (c) => POS_ORDER.indexOf(c.pos) * 3 + caseRank(c.form);
	const ordered = [...candidates].sort((a, b) => rank(a) - rank(b));
	for (const { form, synsets } of ordered) {
		for (const id of synsets) {
			const raw = defs.get(id);
			if (!raw || UNSAFE.test(raw)) continue;
			const clue = tidy(raw);
			// One-word definitions ("Sandwich") are too vague to solve from.
			if (!clue.includes(' ') || clue.length > MAX_CLUE || leaks(clue, form)) continue;
			const words = form.split(' ').length;
			return words > 1 ? `${clue} (${words} wds)` : clue;
		}
	}
	return null;
}

export async function buildCrossword() {
	const blocklist = new Set(
		readFileSync(join(here, 'blocklist.txt'), 'utf8')
			.split(/\r?\n/)
			.map((s) => s.trim().toUpperCase())
			.filter((s) => s && !s.startsWith('#'))
	);

	const scores = new Map();
	for (const line of (await fetchCached(SOURCES.words)).toString('utf8').split(/\r?\n/)) {
		const [word, score] = line.split(';');
		if (!word || !/^[A-Z]+$/.test(word) || word.length < MIN_LEN || word.length > MAX_LEN) continue;
		if (Number(score) >= MIN_SCORE && !blocklist.has(word)) scores.set(word, Number(score));
	}

	const xml = gunzipSync(await fetchCached(SOURCES.wordnet)).toString('utf8');
	const { defs, entries } = parseWordnet(xml);

	const out = [];
	for (const [word, score] of scores) {
		const cands = entries.get(word);
		if (!cands) continue;
		const clue = clueFor(cands, defs);
		if (clue) out.push([word.toLowerCase(), score, clue]);
	}
	out.sort((a, b) => (a[0] < b[0] ? -1 : 1));

	mkdirSync(outDir, { recursive: true });
	writeFileSync(join(outDir, 'pocket-words.json'), JSON.stringify(out));
	const byLen = [3, 4, 5].map((n) => `${n}:${out.filter((e) => e[0].length === n).length}`).join(' ');
	console.log(`${'pocket-words'.padEnd(16)} ${String(out.length).padStart(6)} words (${byLen})`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await buildCrossword();

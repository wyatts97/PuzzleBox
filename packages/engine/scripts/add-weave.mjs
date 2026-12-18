// Checks a batch of new Weave themes and adds the good ones to bank/weave-themes.txt.
//
//   npm run words                      (first: the checks use its output)
//   npm run add-weave -- themes.json
//
// The file looks like this, with the thread written as a normal phrase:
//   {"themes": [{"title": "Garden tools", "thread": "garden shed", "clue": "...", "words": ["rake", ...]}]}
import { appendFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import { checkDraft, themeLine } from './weave-bank.mjs';

/** Test grids per theme, and how many must come out clean. */
const GRIDS = 12;
const CLEAN = 10;

const file = (p) => new URL(p, import.meta.url);
const data = (name) => JSON.parse(readFileSync(file(`../data/${name}.json`), 'utf8'));

function fail(message) {
	console.error(message);
	process.exit(1);
}

const path = process.argv[2];
if (!path) fail('Which file? Try: npm run add-weave -- themes.json');
let drafts;
try {
	// npm runs this from packages/engine, so the path is relative to where the person is.
	drafts = JSON.parse(readFileSync(resolve(process.env.INIT_CWD ?? '.', path), 'utf8')).themes;
} catch (e) {
	fail(`Can't read ${path}: ${e.message}`);
}
if (!Array.isArray(drafts)) fail(`${path} has no list of themes.`);

const existing = data('weave-themes');
const words = data('dictionary');
const blocked = new Set(readFileSync(file('blocklist.txt'), 'utf8').split(/\r?\n/).map((s) => s.trim().toLowerCase()).filter((s) => s && !s.startsWith('#')));
const rules = { dictionary: new Set(words), blocked };

const { module } = await runnerImport(fileURLToPath(file('../src/index.ts')));
const trie = module.buildTrie(module.weaveWords(words));
/** Builds real puzzles from a theme. Clean means no theme word is hidden in the grid without being an answer. */
function cleanGrids(theme) {
	let clean = 0;
	// Stops as soon as the answer is certain either way.
	for (let day = 0; day < GRIDS && clean < CLEAN && clean + GRIDS - day >= CLEAN; day++) {
		try {
			const p = module.generateWeave({ themes: [theme], trie, secret: 'draft', day, rest: module.neverUsed });
			if (!theme.all.some((w) => p.extras.includes(w))) clean++;
		} catch {
			// Counts as not clean.
		}
	}
	return clean;
}

const added = [];
for (const draft of drafts) {
	const name = JSON.stringify(String(draft?.title ?? ''));
	let { theme, problem, dropped = [] } = checkDraft(draft ?? {}, [...existing, ...added], rules);
	if (theme) {
		const clean = cleanGrids(theme);
		if (clean < CLEAN) problem = `fewer than ${CLEAN} of ${GRIDS} test grids came out clean`;
	}
	if (problem) {
		console.log(`- skipped ${name}: ${problem}`);
		continue;
	}
	added.push(theme);
	console.log(`- added ${name}, ${theme.words.length} words${dropped.length ? `, dropped ${dropped.join(', ')}` : ''}`);
}
if (!added.length) fail('No theme passed the checks, so nothing was added.');

const bank = file('../bank/weave-themes.txt');
const gap = readFileSync(bank, 'utf8').endsWith('\n') ? '' : '\n';
appendFileSync(bank, `${gap}${added.map(themeLine).join('\n')}\n`);
console.log(`Added ${added.length} to bank/weave-themes.txt. Run "npm run words" to use them.`);

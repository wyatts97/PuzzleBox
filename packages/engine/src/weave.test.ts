import { describe, expect, it } from 'vitest';
import themesJson from '../data/weave-themes.json';
import dictionary from '../data/dictionary.json';
import {
	buildTrie,
	generateWeave,
	refreshWeave,
	shareWeave,
	spansGrid,
	toWeavePublic,
	validTrace,
	verifyWeave,
	WEAVE_COLS,
	weaveKey,
	weaveScore,
	weaveWords,
	wordsInGrid,
	type WeaveTheme
} from './weave';
import { sealWord, unsealWord } from './fiver';
import { restFrom } from './rotation';
import { wheelHash } from './wordwheel';

const themes = themesJson as WeaveTheme[];
const words = weaveWords(dictionary as string[]);
const trie = buildTrie(words);
const used: [string, number][] = [];
const make = (day: number, uses = used) => generateWeave({ themes, trie, secret: 'test', day, rest: restFrom(uses, day) });
const puzzles = Array.from({ length: 40 }, (_, i) => {
	const p = make(300 + i);
	used.push([weaveKey(p), 300 + i]);
	return p;
});

describe('generateWeave', () => {
	it('tells themes apart by their thread', () => {
		expect(new Set(themes.map((t) => t.span)).size).toBe(themes.length);
	});
	it('uses every letter exactly once', () => {
		for (const p of puzzles) {
			expect(p.letters).toMatch(/^[a-z]{48}$/);
			expect(p.paths.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: 48 }, (_, i) => i));
			p.words.forEach((w, i) => {
				expect(validTrace(p.paths[i])).toBe(true);
				expect(p.paths[i].map((c) => p.letters[c]).join('')).toBe(w);
			});
		}
	});
	it('runs the thread from one side to the other', () => {
		for (const p of puzzles) {
			expect(spansGrid(p.paths[0])).toBe(true);
			expect(themes.some((t) => t.span === p.words[0] && t.title === p.title)).toBe(true);
		}
	});
	it('never crosses two paths', () => {
		for (const p of puzzles) {
			const slants = new Map<string, number>();
			for (const path of p.paths) {
				for (let i = 1; i < path.length; i++) {
					const [a, b] = [path[i - 1], path[i]];
					const dr = Math.floor(b / WEAVE_COLS) - Math.floor(a / WEAVE_COLS);
					const dc = (b % WEAVE_COLS) - (a % WEAVE_COLS);
					if (!dr || !dc) continue;
					const key = `${Math.min(Math.floor(a / WEAVE_COLS), Math.floor(b / WEAVE_COLS))},${Math.min(a % WEAVE_COLS, b % WEAVE_COLS)}`;
					expect(slants.has(key)).toBe(false);
					slants.set(key, dr * dc);
				}
			}
		}
	});
	it('hides enough ordinary words to earn hints, and no unlisted theme words', () => {
		let nearMisses = 0;
		for (const p of puzzles) {
			const theme = themes.find((t) => t.title === p.title)!;
			expect(p.extras.length).toBeGreaterThanOrEqual(12);
			nearMisses += p.extras.filter((w) => theme.all.includes(w)).length;
		}
		expect(nearMisses).toBe(0);
	});
	it('is the same for everyone, with a new theme each day', () => {
		expect(make(300, [])).toEqual(puzzles[0]);
		expect(new Set(puzzles.map((p) => p.title)).size).toBe(40);
	});
});

describe('playing', () => {
	it('finds words through neighbouring letters only, using each letter once', () => {
		const letters = 'cat' + 'x'.repeat(WEAVE_COLS - 3) + 'x'.repeat(42);
		const t = buildTrie(['cat', 'tact', 'act']);
		expect([...wordsInGrid(letters, t)]).toEqual(['cat']);
	});
	it('keeps the answers sealed in what players download', () => {
		const pub = toWeavePublic(puzzles[0], '2026-12-17', (s) => sealWord(s, '2026-12-17'));
		expect(pub.count).toBe(puzzles[0].words.length);
		const { sealed, ...rest } = pub;
		for (const w of puzzles[0].words) expect(JSON.stringify(rest)).not.toContain(w);
		expect(JSON.parse(unsealWord(sealed, '2026-12-17')).words).toEqual(puzzles[0].words);
	});
	it('accepts everyday words that SCOWL ranks as less common', () => {
		for (const w of ['nope', 'tarp', 'yeah', 'heck', 'dork', 'tarps']) expect(words).toContain(w);
	});
	it('updates the ordinary words of a stored puzzle without touching the board', () => {
		const p = puzzles[0];
		const old = toWeavePublic({ ...p, extras: p.extras.slice(0, 5) }, 'salt', (s) => s);
		const now = refreshWeave(old, p.words, 'salt', trie);
		expect(now).toEqual(toWeavePublic(p, 'salt', (s) => s));
		for (const w of p.words) expect(now.extras).not.toContain(wheelHash(w, 'salt'));
	});
	it('only counts as solved with every word', () => {
		const { words: all } = puzzles[0];
		expect(verifyWeave(all, puzzles[0]).solved).toBe(true);
		expect(verifyWeave(all.slice(1), puzzles[0]).solved).toBe(false);
		expect(verifyWeave([...all.slice(1), 'nonsense'], puzzles[0]).solved).toBe(false);
	});
	it('ranks hints after clean solves', () => {
		expect(weaveScore(600, 0)).toBeGreaterThan(weaveScore(60, 1));
		expect(shareWeave(12, 'A clue', 7, 1, 125)).toBe('Puzzlebox Weave #12\n“A clue”\n7 words in 2:05, 1 hint');
	});
});

/**
 * Pocket Crossword: a daily 5×5 mini crossword. Grids use a handful of
 * symmetric block patterns and are filled automatically from a scored word
 * list, so every day is new without anyone writing puzzles by hand.
 */
import { rngFor } from './rng';
import { neverUsed, type Rest } from './rotation';

export const POCKET_SIZE = 5;

/** [answer, quality score 0-100, clue] */
export type PocketEntry = readonly [word: string, score: number, clue: string];

/** Block layouts ('#' = block). Every answer is 3-5 letters and every square is in an across and a down answer. */
export const POCKET_PATTERNS: readonly string[] = [
	'#....' + '.....' + '.....' + '.....' + '....#',
	'....#' + '.....' + '.....' + '.....' + '#....',
	'##...' + '#....' + '.....' + '....#' + '...##',
	'...##' + '....#' + '.....' + '#....' + '##...',
	'#...#' + '.....' + '.....' + '.....' + '#...#',
	'#....' + '#....' + '.....' + '....#' + '....#',
	'....#' + '....#' + '.....' + '#....' + '#....'
];

export type Dir = 'across' | 'down';

export interface Slot {
	dir: Dir;
	/** Clue number shown in the first square. */
	n: number;
	/** Square indexes (row * size + col), in reading order. */
	cells: number[];
}

export interface PocketClue {
	dir: Dir;
	n: number;
	cells: number[];
	text: string;
}

export interface PocketSolution {
	/** 25 characters: letters, '#' for blocks. */
	grid: string;
	clues: PocketClue[];
}

/** What the client receives. The answers are sealed (lightly obfuscated) so autocheck works offline. */
export interface PocketPublic {
	size: number;
	/** 25 characters: '#' block, '.' square. */
	blocks: string;
	clues: PocketClue[];
	sealed: string;
}

/** Finds every across and down answer in a block layout and numbers them the usual way. */
export function slotsFor(blocks: string, size = POCKET_SIZE): Slot[] {
	const open = (r: number, c: number) => r >= 0 && c >= 0 && r < size && c < size && blocks[r * size + c] !== '#';
	const slots: Slot[] = [];
	let n = 0;
	for (let r = 0; r < size; r++) {
		for (let c = 0; c < size; c++) {
			if (!open(r, c)) continue;
			const startsAcross = !open(r, c - 1) && open(r, c + 1);
			const startsDown = !open(r - 1, c) && open(r + 1, c);
			if (!startsAcross && !startsDown) continue;
			n++;
			if (startsAcross) {
				const cells = [];
				for (let k = c; open(r, k); k++) cells.push(r * size + k);
				slots.push({ dir: 'across', n, cells });
			}
			if (startsDown) {
				const cells = [];
				for (let k = r; open(k, c); k++) cells.push(k * size + c);
				slots.push({ dir: 'down', n, cells });
			}
		}
	}
	return slots;
}

/** Per-length index: for each position and letter, a bitset of the words that have that letter there. */
class LengthIndex {
	readonly words: PocketEntry[];
	private readonly bits: Uint32Array[][];
	private readonly chunks: number;

	constructor(words: PocketEntry[], len: number) {
		this.words = words;
		this.chunks = Math.ceil(words.length / 32);
		this.bits = Array.from({ length: len }, () => Array.from({ length: 26 }, () => new Uint32Array(this.chunks)));
		words.forEach(([w], i) => {
			for (let p = 0; p < len; p++) this.bits[p][w.charCodeAt(p) - 97][i >>> 5] |= 1 << (i & 31);
		});
	}

	/** Indexes of words matching a pattern like "c.t" ('.' = any). */
	matches(pattern: string): number[] {
		let acc: Uint32Array | null = null;
		for (let p = 0; p < pattern.length; p++) {
			if (pattern[p] === '.') continue;
			const b = this.bits[p][pattern.charCodeAt(p) - 97];
			if (!acc) acc = b.slice();
			else for (let i = 0; i < this.chunks; i++) acc[i] &= b[i];
		}
		if (!acc) return this.words.map((_, i) => i);
		const out: number[] = [];
		for (let i = 0; i < this.chunks; i++) {
			let v = acc[i];
			while (v) {
				const t = v & -v;
				out.push(i * 32 + 31 - Math.clz32(t));
				v ^= t;
			}
		}
		return out;
	}
}

/** Words in each clue, looked up over and over while filling. */
const clueWords = new WeakMap<PocketEntry, Set<string>>();
function wordsIn(e: PocketEntry): Set<string> {
	let words = clueWords.get(e);
	if (!words) clueWords.set(e, (words = new Set(e[2].toLowerCase().match(/[a-z]+/g))));
	return words;
}

/** Two answers that shouldn't share a grid: "cow" and "cows", the same clue twice, or a clue that names the other answer. */
export const clashes = (a: PocketEntry, b: PocketEntry): boolean =>
	a[0] === b[0] || a[0] === `${b[0]}s` || b[0] === `${a[0]}s` || a[2] === b[2] || wordsIn(a).has(b[0]) || wordsIn(b).has(a[0]);

/** Days before an answer can come back, unless no grid can be filled without it. */
const ANSWER_REST = 30;
/** Days it stays less likely than the others after that. */
const ANSWER_EASE = 60;

/** Word-list score that counts as familiar fill. */
export const PREFERRED_SCORE = 60;

export interface FillPocketOptions {
	entries: readonly PocketEntry[];
	seed: string;
	/** By answer and by whole grid, as in `pocketUses`. */
	rest?: Rest;
	/** Search steps allowed per attempt before trying another layout. */
	budget?: number;
}

/** What a grid uses up: each answer, and the grid itself. */
export const pocketUses = (grid: string): string[] => [...slotsFor(grid.replace(/[a-z]/g, '.')).map((s) => s.cells.map((i) => grid[i]).join('')), grid];

/** Fills a grid with real, clued answers. Same seed, same puzzle. */
export function fillPocket(opts: FillPocketOptions): PocketSolution {
	const { budget = 4000, rest = neverUsed } = opts;
	/** Takes a just-used answer from the front of the queue to the back, easing off as it rests. */
	const tired = (word: string) => 100 * Math.max(0, 1 - rest(word) / ANSWER_EASE);
	const rand = rngFor(opts.seed, 'pocket');
	const indexFor = (minScore: number) => {
		const m = new Map<number, LengthIndex>();
		for (const len of [3, 4, 5]) m.set(len, new LengthIndex(opts.entries.filter(([w, s]) => w.length === len && s >= minScore), len));
		return m;
	};
	// Try the familiar answers first; only reach for so-so fill if a layout won't close.
	const tiers = [indexFor(PREFERRED_SCORE), indexFor(0)];

	for (let attempt = 0; attempt < 60; attempt++) {
		const byLen = tiers[attempt < 40 ? 0 : 1];
		const blocks = POCKET_PATTERNS[Math.floor(rand() * POCKET_PATTERNS.length)];
		const slots = slotsFor(blocks);
		const grid: string[] = blocks.split('').map((c) => (c === '#' ? '#' : '.'));
		const chosen = new Array<PocketEntry | null>(slots.length).fill(null);
		let steps = 0;

		const patternOf = (s: Slot) => s.cells.map((i) => grid[i]).join('');

		const solve = (): boolean => {
			if (++steps > budget) return false;
			// Most constrained open slot first.
			let best = -1;
			let bestMatches: number[] = [];
			for (let i = 0; i < slots.length; i++) {
				if (chosen[i]) continue;
				const m = byLen.get(slots[i].cells.length)!.matches(patternOf(slots[i]));
				if (best === -1 || m.length < bestMatches.length) {
					best = i;
					bestMatches = m;
					if (m.length === 0) return false;
				}
			}
			if (best === -1) return true;

			const slot = slots[best];
			const index = byLen.get(slot.cells.length)!;
			// Better-scored answers first, with some randomness so grids vary.
			const ranked = bestMatches
				.map((i) => ({ e: index.words[i], key: index.words[i][1] + rand() * 40 - tired(index.words[i][0]) }))
				.sort((a, b) => b.key - a.key)
				.slice(0, 30);
			const before = slot.cells.map((i) => grid[i]);
			for (const { e } of ranked) {
				if ((attempt < 30 && rest(e[0]) < ANSWER_REST) || chosen.some((c) => c && clashes(c, e))) continue;
				slot.cells.forEach((cell, k) => (grid[cell] = e[0][k]));
				chosen[best] = e;
				// Slots completed by crossings are picked next (one candidate or none), so they're checked too.
				if (solve()) return true;
				chosen[best] = null;
				slot.cells.forEach((cell, k) => (grid[cell] = before[k]));
			}
			return false;
		};

		if (solve() && rest(grid.join('')) === Infinity) {
			const clues = slots.map((s, i) => ({ dir: s.dir, n: s.n, cells: s.cells, text: chosen[i]![2] }));
			return { grid: grid.join(''), clues };
		}
	}
	throw new Error('Could not fill a Pocket Crossword grid; the word list may be too small.');
}

/** A stored puzzle's clues with any that have since been rewritten. The grid stays as it is. */
export function refreshPocketClues(clues: readonly PocketClue[], grid: string, entries: readonly PocketEntry[]): PocketClue[] {
	const now = new Map(entries.map(([word, , clue]) => [word, clue]));
	return clues.map((c) => ({ ...c, text: now.get(answerFor(grid, c)) ?? c.text }));
}

export function toPocketPublic(sol: PocketSolution, seal: (text: string) => string): PocketPublic {
	return {
		size: POCKET_SIZE,
		blocks: sol.grid.replace(/[a-z]/g, '.'),
		clues: sol.clues,
		sealed: seal(sol.grid)
	};
}

/** The answer word for a clue, read from a solution grid. */
export const answerFor = (grid: string, clue: Pick<PocketClue, 'cells'>): string => clue.cells.map((i) => grid[i]).join('');

export const MAX_SECONDS = 24 * 60 * 60;

/** Ranks clean solves ahead of assisted ones, then faster ahead of slower. */
export function pocketScore(seconds: number, helped: boolean): number {
	const s = Math.min(MAX_SECONDS, Math.max(1, Math.round(seconds)));
	return (helped ? 1 : 2) * 100_000 - s;
}

/** Server-side check: the submitted grid must match the solution exactly. */
export function verifyPocket(entries: string, grid: string): { solved: boolean } {
	return { solved: typeof entries === 'string' && entries.toLowerCase() === grid };
}

export function formatTime(seconds: number): string {
	const s = Math.max(0, Math.round(seconds));
	const h = Math.floor(s / 3600);
	const m = Math.floor((s % 3600) / 60);
	const ss = String(s % 60).padStart(2, '0');
	return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export const POCKET_BUCKETS = ['<1m', '1–2m', '2–5m', '5m+'];

export function pocketBucket(seconds: number): string {
	if (seconds < 60) return POCKET_BUCKETS[0];
	if (seconds < 120) return POCKET_BUCKETS[1];
	if (seconds < 300) return POCKET_BUCKETS[2];
	return POCKET_BUCKETS[3];
}

export function sharePocket(number: number, seconds: number, helped: boolean, appName = 'Puzzlebox'): string {
	return [`${appName} Pocket Crossword #${number}`, `Solved in ${formatTime(seconds)}${helped ? ' with help' : ''}`].join('\n');
}

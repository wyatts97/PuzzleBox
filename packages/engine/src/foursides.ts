/**
 * Four Sides: twelve letters sit around a square, three on each side.
 * Spell words of 3+ letters by moving between letters; two letters in a row
 * can't come from the same side. Each new word starts with the last letter of
 * the one before. Use every letter at least once, in as few words as you can.
 */
import { cyrb53, rngFor, shuffle } from './rng';
import { longestRested, neverUsed, type Rest } from './rotation';

export const SIDES_MIN = 3;
export const SIDES_PAR = 5;
/** Days before the same twelve letters can come back. */
const LETTERS_REST = 730;
/** Days before a word can be part of the two-word solution again. */
const WORD_REST = 180;

export interface SidesSolution {
	/** Four sides of three letters, clockwise from the top. */
	sides: string[][];
	/** Every accepted word for this board. */
	words: string[];
	/** A two-word solution the generator built the board around. */
	pair: [string, string];
}

/** What the client receives: enough to play and check words, without the plain-text answers. */
export interface SidesPublic {
	sides: string[][];
	hashes: string[];
	count: number;
	par: number;
}

export function sidesHash(word: string, salt: string): string {
	return cyrb53(`sides:${salt}:${word}`).toString(36);
}

/** letter -> side index (0-3). */
export function sideMap(sides: readonly (readonly string[])[]): Map<string, number> {
	const m = new Map<string, number>();
	sides.forEach((side, i) => side.forEach((l) => m.set(l, i)));
	return m;
}

/** Why a word can't be played on this board, or null if its shape is fine (dictionary aside). */
export function shapeProblem(word: string, map: Map<string, number>): 'short' | 'letters' | 'same-side' | null {
	if (word.length < SIDES_MIN) return 'short';
	for (let i = 0; i < word.length; i++) {
		const s = map.get(word[i]);
		if (s === undefined) return 'letters';
		if (i > 0 && map.get(word[i - 1]) === s) return 'same-side';
	}
	return null;
}

/** All dictionary words playable on a board. */
export function sidesWordsFor(dict: readonly string[], sides: readonly (readonly string[])[]): string[] {
	const map = sideMap(sides);
	return dict.filter((w) => shapeProblem(w, map) === null);
}

/** Words that could be one half of a two-word solution: no letter twice in a row, 5-9 distinct letters. */
export const isSeedWord = (w: string): boolean => {
	if (w.length < 5 || w.length > 10) return false;
	for (let i = 1; i < w.length; i++) if (w[i] === w[i - 1]) return false;
	const n = new Set(w).size;
	return n >= 5 && n <= 9;
};

/**
 * Splits twelve letters into four sides of three so that no two neighbouring
 * letters in any of `words` share a side. Returns null if impossible.
 */
export function assignSides(letters: readonly string[], words: readonly string[], rand: () => number): string[][] | null {
	const apart = new Map<string, Set<string>>(letters.map((l) => [l, new Set<string>()]));
	for (const w of words) {
		for (let i = 1; i < w.length; i++) {
			if (w[i] === w[i - 1]) return null;
			apart.get(w[i])?.add(w[i - 1]);
			apart.get(w[i - 1])?.add(w[i]);
		}
	}
	// Most-constrained letters first keeps the search tiny.
	const order = shuffle(letters, rand).sort((a, b) => apart.get(b)!.size - apart.get(a)!.size);
	const side = new Map<string, number>();
	const counts = [0, 0, 0, 0];

	const place = (i: number): boolean => {
		if (i === order.length) return true;
		const l = order[i];
		for (const s of shuffle([0, 1, 2, 3], rand)) {
			if (counts[s] === 3) continue;
			if ([...apart.get(l)!].some((n) => side.get(n) === s)) continue;
			side.set(l, s);
			counts[s]++;
			if (place(i + 1)) return true;
			side.delete(l);
			counts[s]--;
		}
		return false;
	};
	if (!place(0)) return null;

	const sides: string[][] = [[], [], [], []];
	for (const l of letters) sides[side.get(l)!].push(l);
	return sides.map((s) => shuffle(s, rand));
}

/** The same board, accepting every word in a larger dictionary too. */
export function widenSides<T extends Pick<SidesSolution, 'sides' | 'words'>>(sol: T, dict: readonly string[]): T {
	return { ...sol, words: [...new Set([...sol.words, ...sidesWordsFor(dict, sol.sides)])].sort() };
}

export interface GenerateSidesOptions {
	/** Familiar words, which decide whether a board has enough to play. */
	words: readonly string[];
	/** Everyday words to build the two-word solution from. */
	seeds: readonly string[];
	seed: string;
	/** By solution word and by letters, as in `sidesUses`. */
	rest?: Rest;
	/** Fewest accepted words a board needs, so there's room to play. */
	minWords?: number;
}

const lettersKey = (words: readonly string[]): string => [...new Set(words.join(''))].sort().join('');

/** What a board uses up: its two-word solution and its twelve letters. */
export const sidesUses = (sol: Pick<SidesSolution, 'pair'>): string[] => [...sol.pair, lettersKey(sol.pair)];

export function generateSides(opts: GenerateSidesOptions): SidesSolution {
	const { minWords = 60, rest = neverUsed } = opts;
	const rand = rngFor(opts.seed, 'sides');
	const seeds = opts.seeds.filter(isSeedWord);
	const byFirst = new Map<string, string[]>();
	for (const w of seeds) byFirst.set(w[0], [...(byFirst.get(w[0]) ?? []), w]);

	for (const first of longestRested(seeds, (w) => w, rest, opts.seed).slice(0, 4000)) {
		const nexts = (byFirst.get(first[first.length - 1]) ?? []).filter((w) => rest(w) >= WORD_REST);
		for (const second of longestRested(nexts, (w) => w, rest, `${opts.seed}:${first}`).slice(0, 300)) {
			const letters = [...new Set(first + second)];
			if (letters.length !== 12 || rest(lettersKey([first, second])) < LETTERS_REST) continue;
			const sides = assignSides(letters, [first, second], rand);
			if (!sides) continue;
			const words = sidesWordsFor(opts.words, sides);
			if (words.length < minWords) continue;
			return { sides, words: [...new Set([...words, first, second])].sort(), pair: [first, second] };
		}
	}
	throw new Error('No Four Sides board found; widen the seed list or lower minWords.');
}

export function toSidesPublic(sol: SidesSolution, salt: string): SidesPublic {
	return {
		sides: sol.sides,
		hashes: sol.words.map((w) => sidesHash(w, salt)).sort(),
		count: sol.words.length,
		par: SIDES_PAR
	};
}

/** Fewer words is better: 2 words = 6 points, down to 1 point for 7 or more. */
export const sidesScore = (wordCount: number): number => Math.max(1, 8 - wordCount);

/** Stats bucket for a finished game. */
export const sidesBucket = (wordCount: number): string => (wordCount >= 6 ? '6+' : String(wordCount));

/** Server-side replay: every word accepted, chained, and all twelve letters used. */
export function verifySides(words: readonly string[], sol: Pick<SidesSolution, 'sides' | 'words'>) {
	const valid = new Set(sol.words);
	const map = sideMap(sol.sides);
	const used = new Set<string>();
	for (let i = 0; i < words.length; i++) {
		const w = words[i];
		if (!valid.has(w) || shapeProblem(w, map)) return { valid: false, solved: false, used: 0 };
		if (i > 0 && w[0] !== words[i - 1][words[i - 1].length - 1]) return { valid: false, solved: false, used: 0 };
		for (const c of w) used.add(c);
	}
	return { valid: true, solved: used.size === 12, used: used.size };
}

export function shareSides(number: number, words: readonly string[], appName = 'Puzzlebox'): string {
	return [`${appName} Four Sides #${number}`, `Solved in ${words.length} word${words.length === 1 ? '' : 's'}`].join('\n');
}

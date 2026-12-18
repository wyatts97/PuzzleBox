/**
 * Wordwheel: make words of 4+ letters from seven letters arranged in a wheel.
 * Every word must use the centre letter; letters may repeat. A word that uses
 * all seven letters is a pangram and earns a bonus.
 */
import { cyrb53, rngFor, shuffle } from './rng';
import { longestRested, neverUsed, type Rest } from './rotation';

export const WHEEL_MIN = 4;
export const PANGRAM_BONUS = 5;

export interface WheelSolution {
	center: string;
	outer: string[];
	words: string[];
}

/** What the client receives: enough to play and check words, without the plain-text answers. */
export interface WheelPublic {
	center: string;
	outer: string[];
	hashes: string[];
	/** Less common words. They score too, but the count, the top score and the ranks leave them out. */
	bonus: string[];
	count: number;
	maxScore: number;
}

export const letterMask = (w: string): number => {
	let m = 0;
	for (let i = 0; i < w.length; i++) m |= 1 << (w.charCodeAt(i) - 97);
	return m;
};

const distinct = (w: string) => new Set(w).size;

export const isPangram = (word: string): boolean => distinct(word) === 7;

/** 4 letters = 1 point, then one more point per extra letter, plus a pangram bonus. */
export function wheelPoints(word: string): number {
	const base = word.length - (WHEEL_MIN - 1);
	return isPangram(word) ? base + PANGRAM_BONUS : base;
}

export function wheelHash(word: string, salt: string): string {
	return cyrb53(`${salt}:${word}`).toString(36);
}

/** All dictionary words playable on a wheel. */
export function wheelWordsFor(dict: readonly string[], letters: string, center: string): string[] {
	const set = letterMask(letters);
	const c = letterMask(center);
	return dict.filter((w) => {
		if (w.length < WHEEL_MIN) return false;
		const m = letterMask(w);
		return (m & ~set) === 0 && (m & c) !== 0;
	});
}

/** Real words on a wheel that aren't among its answers. */
export function wheelBonus(dict: readonly string[], wheel: Pick<WheelSolution, 'center' | 'outer' | 'words'>): string[] {
	const answers = new Set(wheel.words);
	return wheelWordsFor(dict, wheel.center + wheel.outer.join(''), wheel.center).filter((w) => !answers.has(w));
}

export interface GenerateWheelOptions {
	/** Every word that counts as an answer. */
	words: readonly string[];
	/** Familiar words with exactly seven distinct letters, used to choose the letter set. */
	pangrams: readonly string[];
	seed: string;
	/** By letters, as in `wheelKey`. A set of letters only comes back once every other one has been used. */
	rest?: Rest;
	minWords?: number;
	maxWords?: number;
}

/** What marks a set of letters as used. The answers include a word with all seven, so they're enough to tell. */
export const wheelKey = (words: readonly string[]): string => [...new Set(words.join(''))].sort().join('');

export function generateWheel(opts: GenerateWheelOptions): WheelSolution {
	const { minWords = 20, maxWords = 60, rest = neverUsed } = opts;
	const rand = rngFor(opts.seed, 'wheel');
	const masks = opts.words.filter((w) => w.length >= WHEEL_MIN).map((w) => [w, letterMask(w)] as const);
	const tried = new Set<number>();

	for (const p of longestRested(opts.pangrams, (w) => wheelKey([w]), rest, opts.seed)) {
		const set = letterMask(p);
		if (tried.has(set)) continue;
		tried.add(set);
		const letters = [...new Set(p)];
		const inSet = masks.filter(([, m]) => (m & ~set) === 0);
		if (inSet.length < minWords) continue;
		for (const center of shuffle(letters, rand)) {
			const c = letterMask(center);
			const words = inSet.filter(([, m]) => (m & c) !== 0).map(([w]) => w);
			if (words.length >= minWords && words.length <= maxWords) {
				return {
					center,
					outer: shuffle(letters.filter((l) => l !== center), rand),
					words: words.sort()
				};
			}
		}
	}
	throw new Error('No wheel fits the word-count limits; widen minWords/maxWords or the word list.');
}

export function toWheelPublic(sol: WheelSolution, salt: string, bonus: readonly string[] = []): WheelPublic {
	return {
		center: sol.center,
		outer: sol.outer,
		hashes: sol.words.map((w) => wheelHash(w, salt)).sort(),
		bonus: bonus.map((w) => wheelHash(w, salt)).sort(),
		count: sol.words.length,
		maxScore: sol.words.reduce((s, w) => s + wheelPoints(w), 0)
	};
}

/** Server-side: keep only real, unique words from a submitted list and total them. Complete means every answer, bonus words aside. */
export function verifyWheel(found: readonly string[], answers: readonly string[], bonus: readonly string[] = []) {
	const valid = new Set([...answers, ...bonus]);
	const words = [...new Set(found.map((w) => String(w).toLowerCase()))].filter((w) => valid.has(w));
	const score = words.reduce((s, w) => s + wheelPoints(w), 0);
	const have = new Set(words);
	return { words, score, complete: answers.every((w) => have.has(w)) };
}

/**
 * Rank names and the share of the maximum score needed for each. Players' saved stats are grouped by
 * these names, so renaming one needs a step in apps/web/src/lib/migrate.ts.
 */
export const WHEEL_RANKS: ReadonlyArray<readonly [name: string, share: number]> = [
	['Scribbler', 0],
	['Hobbyist', 0.05],
	['Essayist', 0.12],
	['Poet', 0.22],
	['Novelist', 0.35],
	['Wordsmith', 0.5],
	['Laureate', 0.7]
];

export function wheelRank(score: number, maxScore: number) {
	const thresholds = WHEEL_RANKS.map(([name, share]) => ({ name, at: Math.ceil(share * maxScore) }));
	let index = 0;
	thresholds.forEach((t, i) => {
		if (score >= t.at) index = i;
	});
	return { name: thresholds[index].name, index, thresholds, next: thresholds[index + 1] ?? null };
}

export function shareWheel(
	number: number,
	words: readonly string[],
	pub: Pick<WheelPublic, 'count' | 'maxScore'>,
	/** How many of the words are bonus words. */
	bonus = 0,
	appName = 'Puzzlebox'
): string {
	const score = words.reduce((s, w) => s + wheelPoints(w), 0);
	const rank = wheelRank(score, pub.maxScore);
	const pangrams = words.filter(isPangram).length;
	return [
		`${appName} Wordwheel #${number}`,
		`${rank.name} · ${score} pts · ${words.length - bonus}/${pub.count} words${bonus ? ` + ${bonus} bonus` : ''}${pangrams ? ` · ${pangrams} pangram${pangrams === 1 ? '' : 's'}` : ''}`
	].join('\n');
}

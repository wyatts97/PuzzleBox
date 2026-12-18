/**
 * Clusters: sort sixteen words into four hidden groups of four.
 *
 * Puzzles are assembled from a category bank (see scripts/build-categories.mjs).
 * `fits` lists every category each word could belong to, so the generator can prove
 * there is exactly one way to split the sixteen words, while still leaving words in
 * that look like they belong somewhere else.
 */
import { rngFor, shuffle } from './rng';
import { longestRested, type Rest } from './rotation';

export const CLUSTERS_GROUP = 4;
/** Wrong guesses allowed. The fourth one ends the game. */
export const CLUSTERS_MISTAKES = 4;

export type ClusterTier = 1 | 2 | 3 | 4;

export interface ClusterCategory {
	title: string;
	/** 1 is the most straightforward, 4 is wordplay. */
	tier: ClusterTier;
	words: string[];
}

export interface ClusterBank {
	cats: ClusterCategory[];
	/** word -> indexes into `cats` of every category it could fit. */
	fits: Record<string, number[]>;
}

export interface ClusterGroup {
	title: string;
	tier: ClusterTier;
	words: string[];
}

export interface ClustersPuzzle {
	/** All sixteen words, shuffled. */
	words: string[];
	/** Easiest first. */
	groups: ClusterGroup[];
}

/**
 * Counts the ways to split `words` into groups of four where each group shares some
 * category, stopping at `limit`. A fair puzzle has exactly one.
 */
export function countSplits(words: readonly string[], fits: ClusterBank['fits'], limit = 2): number {
	const byCat = new Map<number, number[]>();
	words.forEach((w, i) => {
		for (const c of fits[w] ?? []) byCat.set(c, [...(byCat.get(c) ?? []), i]);
	});

	// Every distinct foursome that shares at least one category, as a bitmask.
	const groups = new Set<number>();
	for (const members of byCat.values()) {
		for (let a = 0; a < members.length - 3; a++)
			for (let b = a + 1; b < members.length - 2; b++)
				for (let c = b + 1; c < members.length - 1; c++)
					for (let d = c + 1; d < members.length; d++)
						groups.add((1 << members[a]) | (1 << members[b]) | (1 << members[c]) | (1 << members[d]));
	}
	const byLowest = new Map<number, number[]>();
	for (const g of groups) {
		const low = Math.log2(g & -g);
		byLowest.set(low, [...(byLowest.get(low) ?? []), g]);
	}

	const all = (1 << words.length) - 1;
	let count = 0;
	const place = (used: number) => {
		if (used === all) {
			count++;
			return;
		}
		const free = ~used & all;
		for (const g of byLowest.get(Math.log2(free & -free)) ?? []) {
			if (g & used) continue;
			place(used | g);
			if (count >= limit) return;
		}
	};
	place(0);
	return count;
}

/** Words that give each other away or look like a mistake side by side: "marsh" and "marshal". */
function clash(a: string, b: string): boolean {
	if (a === b) return true;
	const [short, long] = a.length <= b.length ? [a, b] : [b, a];
	if (long.split(/[ '-]/).includes(short)) return true; // "wheel" and "steering wheel"
	return (short.length >= 3 && long.startsWith(short)) || (short.length >= 5 && short.slice(0, 5) === long.slice(0, 5));
}

/** How many words look like they belong to another of the puzzle's groups, plus tempting groups that aren't real. */
function trickiness(groups: readonly number[], words: readonly string[], fits: ClusterBank['fits']): number {
	let score = 0;
	const touching = new Map<number, number>();
	for (const w of words) {
		const f = fits[w] ?? [];
		if (groups.filter((g) => f.includes(g)).length > 1) score++;
		for (const c of f) touching.set(c, (touching.get(c) ?? 0) + 1);
	}
	for (const [c, n] of touching) if (n >= CLUSTERS_GROUP && !groups.includes(c)) score += 2;
	return score;
}

export interface ClustersOptions {
	bank: ClusterBank;
	secret: string;
	day: number;
	/** By category title. */
	rest: Rest;
}

const TIERS: readonly ClusterTier[] = [1, 2, 3, 4];
/** Days a category waits before it can come back. */
const REST_DAYS = 30;
/** Categories of each tier to choose between on a day: enough to find a tricky mix, few enough to try them all. */
const HAND: Record<ClusterTier, number> = { 1: 6, 2: 8, 3: 10, 4: 8 };
/** Decoys to aim for. More than this stops being fair. */
const TRICKY_ENOUGH = 4;
const COMBOS = 16;
const FILLS = 25;

export function generateClusters({ bank, secret, day, rest }: ClustersOptions): ClustersPuzzle {
	const { cats, fits } = bank;
	const rand = rngFor(secret, 'clusters', String(day));
	const hands = TIERS.map((tier) => {
		const ids = cats.flatMap((c, i) => (c.tier === tier ? [i] : []));
		const ready = longestRested(ids, (i) => cats[i].title, rest, `${secret}:clusters`).filter(
			(i, n) => n < HAND[tier] || rest(cats[i].title) >= REST_DAYS
		);
		return shuffle(ready, rand).slice(0, HAND[tier]);
	});

	// Words of one category that could pass for another are what make a puzzle tricky,
	// so prefer foursomes of categories that share some.
	const shared = new Map<string, number>();
	const overlap = (a: number, b: number): number => {
		const key = `${a}:${b}`;
		let n = shared.get(key);
		if (n === undefined) {
			n = Math.min(3, cats[a].words.filter((w) => fits[w]?.includes(b)).length) + Math.min(3, cats[b].words.filter((w) => fits[w]?.includes(a)).length);
			shared.set(key, n);
		}
		return n;
	};
	const combos: { picked: number[]; score: number }[] = [];
	for (const a of hands[0])
		for (const b of hands[1])
			for (const c of hands[2])
				for (const d of hands[3]) {
					const picked = [a, b, c, d];
					let score = rand() * 4;
					for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) score += overlap(picked[i], picked[j]);
					combos.push({ picked, score });
				}
	combos.sort((x, y) => y.score - x.score);

	let best: { picked: number[]; words: string[][]; score: number } | null = null;
	for (const [n, { picked }] of combos.entries()) {
		if (best && (n >= COMBOS || best.score >= TRICKY_ENOUGH)) break;
		for (let fill = 0; fill < FILLS; fill++) {
			const words = fillGroups(bank, picked, rand);
			if (!words || countSplits(words.flat(), fits) !== 1) continue;
			const score = Math.min(TRICKY_ENOUGH, trickiness(picked, words.flat(), fits));
			if (!best || score > best.score) best = { picked, words, score };
			if (score >= TRICKY_ENOUGH) break;
		}
	}
	if (!best) throw new Error('Could not make a Clusters puzzle');
	const { picked, words } = best;
	return {
		words: shuffle(words.flat(), rand),
		groups: picked.map((i, g) => ({ title: cats[i].title, tier: cats[i].tier, words: words[g] }))
	};
}

/** Picks four words for each category, leaning towards ones that could pass for another group. */
function fillGroups({ cats, fits }: ClusterBank, picked: readonly number[], rand: () => number): string[][] | null {
	const chosen: string[] = [];
	const groups: string[][] = [];
	for (const g of shuffle(picked, rand)) {
		const rank = new Map(
			cats[g].words.map((w) => [w, rand() - (picked.some((p) => p !== g && fits[w]?.includes(p)) && rand() < 0.6 ? 1 : 0)])
		);
		const group: string[] = [];
		for (const w of cats[g].words.slice().sort((a, b) => rank.get(a)! - rank.get(b)!)) {
			if (chosen.some((x) => clash(x, w))) continue;
			group.push(w);
			chosen.push(w);
			if (group.length === CLUSTERS_GROUP) break;
		}
		if (group.length < CLUSTERS_GROUP) return null;
		groups[picked.indexOf(g)] = group;
	}
	return groups;
}

/** Index of the group a guess matches exactly, or -1. */
export function matchGroup(guess: readonly string[], groups: readonly ClusterGroup[]): number {
	return groups.findIndex((g) => guess.length === CLUSTERS_GROUP && guess.every((w) => g.words.includes(w)));
}

/** Three of the four belong together. */
export const oneAway = (guess: readonly string[], groups: readonly ClusterGroup[]): boolean =>
	groups.some((g) => guess.filter((w) => g.words.includes(w)).length === CLUSTERS_GROUP - 1);

export const sameGuess = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((w) => b.includes(w));

export interface ClustersReplay {
	valid: boolean;
	solved: boolean;
	mistakes: number;
	/** Group indexes in the order they were found. */
	found: number[];
}

/** Plays a list of guesses through, as the server does to check a result. */
export function replayClusters(guesses: readonly (readonly string[])[], groups: readonly ClusterGroup[]): ClustersReplay {
	const words = new Set(groups.flatMap((g) => g.words));
	const found: number[] = [];
	let mistakes = 0;
	let valid = guesses.length > 0;
	guesses.forEach((guess, i) => {
		const over = found.length === groups.length || mistakes >= CLUSTERS_MISTAKES;
		const ok = guess.length === CLUSTERS_GROUP && new Set(guess).size === CLUSTERS_GROUP && guess.every((w) => words.has(w));
		if (over || !ok || guesses.slice(0, i).some((g) => sameGuess(g, guess))) {
			valid = false;
			return;
		}
		const g = matchGroup(guess, groups);
		if (g >= 0) found.push(g);
		else mistakes++;
	});
	// Finding three groups leaves only one possible fourth, so it counts as found.
	if (found.length === groups.length - 1 && mistakes < CLUSTERS_MISTAKES) found.push(groups.findIndex((_, g) => !found.includes(g)));
	return { valid, solved: found.length === groups.length, mistakes, found };
}

/** 5 points for a perfect game, one less for each mistake, 0 if it wasn't solved. */
export const clustersScore = (r: Pick<ClustersReplay, 'solved' | 'mistakes'>): number => (r.solved ? 5 - r.mistakes : 0);

export const CLUSTERS_BUCKETS = ['0', '1', '2', '3', 'X'];

/** Plain text can't carry the app's colours, so each tier is a fuller square (not emoji). */
export const CLUSTER_MARKS: Record<ClusterTier, string> = { 1: '□', 2: '▤', 3: '▦', 4: '■' };

export function shareClusters(
	number: number,
	guesses: readonly (readonly string[])[],
	groups: readonly ClusterGroup[],
	appName = 'Puzzlebox'
): string {
	const r = replayClusters(guesses, groups);
	const tierOf = (w: string) => groups.find((g) => g.words.includes(w))?.tier ?? 1;
	const rows = guesses.map((guess) => guess.map((w) => CLUSTER_MARKS[tierOf(w)]).join(''));
	const result = r.solved ? (r.mistakes ? `${r.mistakes} ${r.mistakes === 1 ? 'mistake' : 'mistakes'}` : 'Perfect') : 'Not solved';
	return [`${appName} Clusters #${number} · ${result}`, '', ...rows].join('\n');
}

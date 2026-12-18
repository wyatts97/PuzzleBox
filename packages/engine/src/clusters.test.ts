import { describe, expect, it } from 'vitest';
import bankJson from '../data/clusters.json';
import {
	clustersScore,
	countSplits,
	generateClusters,
	matchGroup,
	oneAway,
	replayClusters,
	shareClusters,
	type ClusterBank,
	type ClusterGroup
} from './clusters';
import { restFrom } from './rotation';

const bank = bankJson as unknown as ClusterBank;
const DAYS = Array.from({ length: 60 }, (_, i) => 300 + i);

const groups: ClusterGroup[] = [
	{ title: 'A', tier: 1, words: ['a1', 'a2', 'a3', 'a4'] },
	{ title: 'B', tier: 2, words: ['b1', 'b2', 'b3', 'b4'] },
	{ title: 'C', tier: 3, words: ['c1', 'c2', 'c3', 'c4'] },
	{ title: 'D', tier: 4, words: ['d1', 'd2', 'd3', 'd4'] }
];
const A = groups[0].words;
const B = groups[1].words;
const C = groups[2].words;

describe('clusters bank', () => {
	it('only offers words it knows how to check', () => {
		for (const [i, cat] of bank.cats.entries()) {
			expect(cat.words.length, cat.title).toBeGreaterThanOrEqual(4);
			for (const w of cat.words) expect(bank.fits[w], `${cat.title}: ${w}`).toContain(i);
		}
	});
});

describe('countSplits', () => {
	const fits = Object.fromEntries(groups.flatMap((g, i) => g.words.map((w) => [w, [i]])));
	const words = groups.flatMap((g) => g.words);

	it('finds the one split when nothing overlaps', () => {
		expect(countSplits(words, fits)).toBe(1);
	});
	it('allows a decoy, but spots two words that could swap', () => {
		expect(countSplits(words, { ...fits, a1: [0, 1] })).toBe(1);
		expect(countSplits(words, { ...fits, a1: [0, 1], b1: [0, 1] })).toBe(2);
	});
});

describe('generateClusters', () => {
	const used: [string, number][] = [];
	const make = (day: number, uses = used) => generateClusters({ bank, secret: 'test', day, rest: restFrom(uses, day) });
	const puzzles = DAYS.map((day) => {
		const p = make(day);
		for (const g of p.groups) used.push([g.title, day]);
		return p;
	});

	it('makes four groups of four different words, one from each tier', () => {
		for (const p of puzzles) {
			expect(p.groups.map((g) => g.tier)).toEqual([1, 2, 3, 4]);
			expect(new Set(p.words).size).toBe(16);
			expect(p.groups.flatMap((g) => g.words).sort()).toEqual([...p.words].sort());
		}
	});
	it('has exactly one answer', () => {
		for (const p of puzzles) expect(countSplits(p.words, bank.fits)).toBe(1);
	});
	it('is the same for everyone on the same day, and different the next day', () => {
		expect(make(DAYS[0], [])).toEqual(puzzles[0]);
		expect(puzzles[1].words).not.toEqual(puzzles[0].words);
	});
	it('waits at least thirty days before a category comes back', () => {
		const last = new Map<string, number>();
		puzzles.forEach((p, day) => {
			for (const { title } of p.groups) {
				expect(day - (last.get(title) ?? -99), title).toBeGreaterThanOrEqual(30);
				last.set(title, day);
			}
		});
	});
	it('usually has words that look like they belong to another group', () => {
		const decoys = puzzles.map((p) => {
			const ids = p.groups.map((g) => bank.cats.findIndex((c) => c.title === g.title && g.words.every((w) => c.words.includes(w))));
			return p.words.filter((w) => ids.filter((i) => bank.fits[w].includes(i)).length > 1).length;
		});
		expect(decoys.filter((n) => n >= 2).length / decoys.length).toBeGreaterThan(0.6);
	});
});

describe('playing', () => {
	it('matches groups in any order and knows when a guess is one away', () => {
		expect(matchGroup(['a4', 'a1', 'a3', 'a2'], groups)).toBe(0);
		expect(matchGroup(['a1', 'a2', 'a3', 'b1'], groups)).toBe(-1);
		expect(oneAway(['a1', 'a2', 'a3', 'b1'], groups)).toBe(true);
		expect(oneAway(['a1', 'a2', 'b2', 'b1'], groups)).toBe(false);
	});
	it('replays a game, filling in the last group', () => {
		const r = replayClusters([A, ['b1', 'b2', 'b3', 'c1'], B, C], groups);
		expect(r).toEqual({ valid: true, solved: true, mistakes: 1, found: [0, 1, 2, 3] });
		expect(clustersScore(r)).toBe(4);
	});
	it('ends after four mistakes', () => {
		const wrong = ['b1', 'b2', 'b3', 'b4'].map((b) => ['a1', 'a2', 'a3', b]);
		const r = replayClusters(wrong, groups);
		expect(r.solved).toBe(false);
		expect(clustersScore(r)).toBe(0);
		expect(replayClusters([...wrong, A], groups).valid).toBe(false);
	});
	it('rejects repeats, unknown words and short guesses', () => {
		expect(replayClusters([['a1', 'a2', 'a3', 'b1'], ['b1', 'a3', 'a2', 'a1']], groups).valid).toBe(false);
		expect(replayClusters([['a1', 'a2', 'a3', 'zz']], groups).valid).toBe(false);
		expect(replayClusters([['a1', 'a2', 'a3']], groups).valid).toBe(false);
		expect(replayClusters([], groups).valid).toBe(false);
	});
	it('shares without emoji or answers', () => {
		const text = shareClusters(12, [['a1', 'a2', 'a3', 'b1'], A, B, C], groups);
		expect(text).toBe('Puzzlebox Clusters #12 · 1 mistake\n\n□□□▤\n□□□□\n▤▤▤▤\n▦▦▦▦');
	});
});

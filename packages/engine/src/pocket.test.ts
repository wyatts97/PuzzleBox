import { describe, expect, it } from 'vitest';
import {
	answerFor,
	fillPocket,
	formatTime,
	pocketBucket,
	pocketScore,
	sharePocket,
	slotsFor,
	toPocketPublic,
	verifyPocket,
	type PocketEntry
} from './pocket';

// A grid that fits the "##..." layout:
//   # # H U G
//   # T U N A
//   W O R D S
//   A F R O #
//   G U Y # #
const WORDS = ['hug', 'tuna', 'words', 'afro', 'guy', 'hurry', 'undo', 'gas', 'tofu', 'wag'];
const entries: PocketEntry[] = WORDS.map((w) => [w, 90, `Clue for ${w}`]);

describe('slotsFor', () => {
	it('numbers across and down answers in reading order', () => {
		const slots = slotsFor('##...' + '#....' + '.....' + '....#' + '...##');
		expect(slots.map((s) => `${s.n}${s.dir[0]}:${s.cells.length}`)).toEqual([
			'1a:3', '1d:5', '2d:4', '3d:3', '4a:4', '4d:4', '5a:5', '5d:3', '6a:4', '7a:3'
		]);
		expect(slots[0].cells).toEqual([2, 3, 4]);
		expect(slots[1].cells).toEqual([2, 7, 12, 17, 22]);
	});
});

describe('fillPocket', () => {
	it('fills a grid where every answer is a clued, unique word', () => {
		const sol = fillPocket({ entries, seed: 'test' });
		// The word set fits this grid or its mirror image across the diagonal.
		expect(['##hug#tunawordsafro#guy##', '##wag#tofuhurryundo#gas##']).toContain(sol.grid);
		const answers = sol.clues.map((c) => answerFor(sol.grid, c));
		expect(answers.sort()).toEqual([...WORDS].sort());
		for (const c of sol.clues) expect(c.text).toBe(`Clue for ${answerFor(sol.grid, c)}`);
	});

	it('is the same every time for a seed', () => {
		expect(fillPocket({ entries, seed: 'a' })).toEqual(fillPocket({ entries, seed: 'a' }));
	});

	it('gives up cleanly when nothing fits', () => {
		expect(() => fillPocket({ entries: entries.slice(0, 3), seed: 'x', budget: 50 })).toThrow(/word list/);
	});
});

describe('public payload and checking', () => {
	const sol = fillPocket({ entries, seed: 'test' });
	it('hides letters in the layout and seals the answers', () => {
		const pub = toPocketPublic(sol, (s) => `sealed:${s.length}`);
		expect(pub.blocks).toBe('##...' + '#....' + '.....' + '....#' + '...##');
		expect(pub.sealed).toBe('sealed:25');
	});
	it('only accepts the exact grid', () => {
		expect(verifyPocket(sol.grid.toUpperCase(), sol.grid).solved).toBe(true);
		expect(verifyPocket(sol.grid.replace(/[a-z]/, 'x'), sol.grid).solved).toBe(false);
	});
});

describe('scoring', () => {
	it('ranks clean solves first, then faster ones', () => {
		expect(pocketScore(30, false)).toBeGreaterThan(pocketScore(90, false));
		expect(pocketScore(9000, false)).toBeGreaterThan(pocketScore(5, true));
	});
	it('formats times and buckets them', () => {
		expect(formatTime(5)).toBe('0:05');
		expect(formatTime(83)).toBe('1:23');
		expect(formatTime(3725)).toBe('1:02:05');
		expect(pocketBucket(45)).toBe('<1m');
		expect(pocketBucket(400)).toBe('5m+');
	});
	it('shares the time without answers', () => {
		expect(sharePocket(12, 83, false)).toBe('Puzzlebox Pocket Crossword #12\nSolved in 1:23');
		expect(sharePocket(12, 83, true)).toBe('Puzzlebox Pocket Crossword #12\nSolved in 1:23 with help');
	});
});

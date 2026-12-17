import { describe, expect, it } from 'vitest';
import { rngFor } from './rng';
import {
	conflicts,
	countSolutions,
	generateSudoku,
	logicSolve,
	parseGrid,
	randomFullGrid,
	shareSudoku,
	SUDOKU_LEVELS,
	sudokuBucket,
	toSudokuPublic,
	verifySudoku
} from './sudoku';

const isValidFull = (g: number[]) => {
	if (g.includes(0)) return false;
	const groups = [
		...Array.from({ length: 9 }, (_, r) => g.slice(r * 9, r * 9 + 9)),
		...Array.from({ length: 9 }, (_, c) => Array.from({ length: 9 }, (_, r) => g[r * 9 + c])),
		...Array.from({ length: 9 }, (_, b) =>
			Array.from({ length: 9 }, (_, k) => g[(Math.floor(b / 3) * 3 + Math.floor(k / 3)) * 9 + (b % 3) * 3 + (k % 3)])
		)
	];
	return groups.every((u) => new Set(u).size === 9);
};

describe('full grids', () => {
	it('fills a valid grid', () => {
		expect(isValidFull(randomFullGrid(rngFor('x')))).toBe(true);
	});
});

describe('logicSolve', () => {
	// A well-known easy puzzle: singles are enough.
	const EASY = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
	it('solves an easy puzzle with singles only', () => {
		const r = logicSolve(parseGrid(EASY), 1);
		expect(r.solved).toBe(true);
		expect(r.tier).toBe(1);
		expect(isValidFull(r.grid)).toBe(true);
	});
	it('stops rather than guess on a puzzle with many solutions', () => {
		const r = logicSolve(parseGrid('.'.repeat(81)), 3);
		expect(r.solved).toBe(false);
	});
});

describe('generateSudoku', () => {
	for (const level of SUDOKU_LEVELS) {
		it(`makes a ${level} puzzle with one solution`, () => {
			const p = generateSudoku('2026-12-17', level);
			const givens = parseGrid(p.givens);
			expect(countSolutions(givens)).toBe(1);
			expect(isValidFull(parseGrid(p.solution))).toBe(true);
			// Every given matches the solution.
			givens.forEach((d, i) => d && expect(String(d)).toBe(p.solution[i]));
		});
	}

	it('gets harder by level', () => {
		const tiers = SUDOKU_LEVELS.map((l) => generateSudoku('day-1', l));
		expect(tiers[0].tier).toBe(1);
		expect(tiers[1].tier).toBe(2);
		expect(tiers[2].tier).toBeGreaterThanOrEqual(2);
		const count = (s: string) => s.replace(/\./g, '').length;
		expect(count(tiers[0].givens)).toBeGreaterThan(count(tiers[2].givens));
	});

	it('is the same every time for a seed', () => {
		expect(generateSudoku('s', 'hard')).toEqual(generateSudoku('s', 'hard'));
	});
});

describe('checking and sharing', () => {
	const p = generateSudoku('check', 'easy');
	it('seals the answer in the public payload', () => {
		const pub = toSudokuPublic(p, (s) => `sealed:${s.length}`);
		expect(pub).toEqual({ level: 'easy', givens: p.givens, sealed: 'sealed:81' });
	});
	it('only accepts the exact solution', () => {
		expect(verifySudoku(p.solution, p.solution).solved).toBe(true);
		expect(verifySudoku(p.givens, p.solution).solved).toBe(false);
		expect(verifySudoku(42, p.solution).solved).toBe(false);
	});
	it('finds clashing digits', () => {
		const cells = new Array(81).fill(0);
		cells[0] = 5;
		cells[8] = 5;
		cells[40] = 5;
		expect([...conflicts(cells)].sort((a, b) => a - b)).toEqual([0, 8]);
	});
	it('buckets times and shares without the grid', () => {
		expect(sudokuBucket(200)).toBe('<5m');
		expect(sudokuBucket(1500)).toBe('20m+');
		expect(shareSudoku(3, 'hard', 754, false)).toBe('Puzzlebox Sudoku #3 · Hard\nSolved in 12:34');
	});
});

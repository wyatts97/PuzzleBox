/**
 * Sudoku: three daily puzzles (easy, medium, hard). Each is cut down from a
 * random full grid one symmetric pair of givens at a time, and a cut is kept
 * only if a person could still solve the puzzle by logic alone, using the
 * techniques allowed for its level. A puzzle that logic can finish has exactly
 * one solution, so no guessing is ever needed.
 */
import { formatTime } from './pocket';
import { rngFor, shuffle } from './rng';

export const SUDOKU_LEVELS = ['easy', 'medium', 'hard'] as const;
export type SudokuLevel = (typeof SUDOKU_LEVELS)[number];

export const SUDOKU_LEVEL_NAMES: Record<SudokuLevel, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

/**
 * Techniques, by tier:
 * 1. singles: the only digit left for a square, or the only square left for a digit in a row, column or box.
 * 2. locked candidates (pointing and claiming), naked pairs, hidden pairs.
 * 3. naked triples, X-wing.
 */
export type Tier = 1 | 2 | 3;

interface LevelSpec {
	/** Highest technique tier the puzzle may need. */
	maxTier: Tier;
	/** Stop removing givens at this many (easy puzzles keep more). */
	minGivens: number;
	/** Grids to try. The one needing the highest tier wins, then the one with fewest givens. */
	attempts: number;
}

const LEVELS: Record<SudokuLevel, LevelSpec> = {
	easy: { maxTier: 1, minGivens: 36, attempts: 1 },
	// The first grid that needs a tier 2 technique (most do within a few tries).
	medium: { maxTier: 2, minGivens: 28, attempts: 40 },
	// The hardest of several: highest tier, then most advanced steps, then fewest givens.
	hard: { maxTier: 3, minGivens: 22, attempts: 12 }
};

// ---- geometry ----

const ROW = (i: number) => Math.floor(i / 9);
const COL = (i: number) => i % 9;
const BOX = (i: number) => Math.floor(ROW(i) / 3) * 3 + Math.floor(COL(i) / 3);

/** 27 units: 9 rows, 9 columns, 9 boxes. */
const UNITS: number[][] = [
	...Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => r * 9 + c)),
	...Array.from({ length: 9 }, (_, c) => Array.from({ length: 9 }, (_, r) => r * 9 + c)),
	...Array.from({ length: 9 }, (_, b) =>
		Array.from({ length: 9 }, (_, k) => (Math.floor(b / 3) * 3 + Math.floor(k / 3)) * 9 + (b % 3) * 3 + (k % 3))
	)
];

const PEERS: number[][] = Array.from({ length: 81 }, (_, i) => {
	const set = new Set<number>();
	for (let j = 0; j < 81; j++) if (j !== i && (ROW(j) === ROW(i) || COL(j) === COL(i) || BOX(j) === BOX(i))) set.add(j);
	return [...set];
});

const ALL = 0x1ff;
const bit = (d: number) => 1 << (d - 1);
const popcount = (m: number) => {
	let n = 0;
	while (m) {
		m &= m - 1;
		n++;
	}
	return n;
};
const digitOf = (m: number) => 31 - Math.clz32(m) + 1;

/** "53..7...." style: 81 characters, '.' for an empty square. */
export const parseGrid = (s: string): number[] => s.split('').map((c) => (c >= '1' && c <= '9' ? Number(c) : 0));
export const gridString = (g: readonly number[]): string => g.map((d) => (d ? String(d) : '.')).join('');

// ---- full grids ----

/** Fills an empty grid at random. Plain backtracking with the most constrained square first. */
export function randomFullGrid(rand: () => number): number[] {
	const g = new Array<number>(81).fill(0);
	const fill = (): boolean => {
		let best = -1;
		let bestMask = 0;
		let bestCount = 10;
		for (let i = 0; i < 81; i++) {
			if (g[i]) continue;
			let used = 0;
			for (const p of PEERS[i]) if (g[p]) used |= bit(g[p]);
			const mask = ALL & ~used;
			const n = popcount(mask);
			if (n < bestCount) {
				best = i;
				bestMask = mask;
				bestCount = n;
				if (n <= 1) break;
			}
		}
		if (best === -1) return true;
		if (bestCount === 0) return false;
		const digits = shuffle(
			[1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => bestMask & bit(d)),
			rand
		);
		for (const d of digits) {
			g[best] = d;
			if (fill()) return true;
		}
		g[best] = 0;
		return false;
	};
	fill();
	return g;
}

/** Counts solutions, stopping at `limit`. Used by tests to confirm uniqueness. */
export function countSolutions(grid: readonly number[], limit = 2): number {
	const g = grid.slice();
	let count = 0;
	const go = (): boolean => {
		let best = -1;
		let bestMask = 0;
		let bestCount = 10;
		for (let i = 0; i < 81; i++) {
			if (g[i]) continue;
			let used = 0;
			for (const p of PEERS[i]) if (g[p]) used |= bit(g[p]);
			const mask = ALL & ~used;
			const n = popcount(mask);
			if (n < bestCount) {
				best = i;
				bestMask = mask;
				bestCount = n;
			}
		}
		if (best === -1) return ++count >= limit;
		for (let d = 1; d <= 9; d++) {
			if (!(bestMask & bit(d))) continue;
			g[best] = d;
			if (go()) return true;
		}
		g[best] = 0;
		return false;
	};
	go();
	return count;
}

// ---- solving by logic ----

export interface LogicResult {
	solved: boolean;
	/** Highest tier of technique the solve needed (0 if nothing was missing). */
	tier: 0 | Tier;
	/** How many times a technique beyond singles was needed. */
	advanced: number;
	grid: number[];
}

/** Solves like a person: always the simplest technique that makes progress. */
export function logicSolve(givens: readonly number[], maxTier: Tier = 3): LogicResult {
	const g = givens.slice();
	const cand = new Array<number>(81).fill(ALL);
	let tier: 0 | Tier = 0;
	let advanced = 0;
	let broken = false;

	const place = (i: number, d: number) => {
		g[i] = d;
		cand[i] = 0;
		for (const p of PEERS[i]) {
			if (cand[p] & bit(d)) {
				cand[p] &= ~bit(d);
				if (!g[p] && !cand[p]) broken = true;
			}
		}
	};
	for (let i = 0; i < 81; i++) {
		if (!g[i]) continue;
		const d = g[i];
		g[i] = 0;
		place(i, d);
	}

	/** Removes digits in `mask` from cell i; reports whether anything changed. */
	const strip = (i: number, mask: number): boolean => {
		if (g[i] || !(cand[i] & mask)) return false;
		cand[i] &= ~mask;
		if (!cand[i]) broken = true;
		return true;
	};

	const singles = (): boolean => {
		for (let i = 0; i < 81; i++) {
			if (!g[i] && popcount(cand[i]) === 1) {
				place(i, digitOf(cand[i]));
				return true;
			}
		}
		for (const unit of UNITS) {
			for (let d = 1; d <= 9; d++) {
				let spot = -1;
				let n = 0;
				for (const i of unit) {
					if (g[i] === d) {
						n = -1;
						break;
					}
					if (cand[i] & bit(d)) {
						spot = i;
						n++;
					}
				}
				if (n === 1) {
					place(spot, d);
					return true;
				}
			}
		}
		return false;
	};

	const lockedCandidates = (): boolean => {
		let changed = false;
		for (let d = 1; d <= 9; d++) {
			const b = bit(d);
			for (let u = 0; u < 27; u++) {
				const cells = UNITS[u].filter((i) => cand[i] & b);
				if (cells.length < 2) continue;
				if (u >= 18) {
					// Pointing: inside a box, the digit sits on one row or column only.
					const rows = new Set(cells.map(ROW));
					const cols = new Set(cells.map(COL));
					const line = rows.size === 1 ? UNITS[ROW(cells[0])] : cols.size === 1 ? UNITS[9 + COL(cells[0])] : null;
					if (line) for (const i of line) if (BOX(i) !== u - 18) changed = strip(i, b) || changed;
				} else {
					// Claiming: along a row or column, the digit sits in one box only.
					const boxes = new Set(cells.map(BOX));
					if (boxes.size === 1) for (const i of UNITS[18 + BOX(cells[0])]) if (!cells.includes(i) && !UNITS[u].includes(i)) changed = strip(i, b) || changed;
				}
				if (changed) return true;
			}
		}
		return false;
	};

	/** Naked subsets of size n: n squares that between them allow only n digits. */
	const nakedSubset = (n: number): boolean => {
		for (const unit of UNITS) {
			const open = unit.filter((i) => !g[i] && popcount(cand[i]) <= n);
			const pick = (start: number, chosen: number[], mask: number): boolean => {
				if (popcount(mask) > n) return false;
				if (chosen.length === n) {
					if (popcount(mask) !== n) return false;
					let changed = false;
					for (const i of unit) if (!chosen.includes(i)) changed = strip(i, mask) || changed;
					return changed;
				}
				for (let k = start; k < open.length; k++) if (pick(k + 1, [...chosen, open[k]], mask | cand[open[k]])) return true;
				return false;
			};
			if (pick(0, [], 0)) return true;
		}
		return false;
	};

	/** Hidden pairs: two digits that can only go in the same two squares of a unit. */
	const hiddenPair = (): boolean => {
		for (const unit of UNITS) {
			const spots = new Map<number, number[]>();
			for (let d = 1; d <= 9; d++) {
				const where = unit.filter((i) => cand[i] & bit(d));
				if (where.length === 2) spots.set(d, where);
			}
			const ds = [...spots.keys()];
			for (let a = 0; a < ds.length; a++) {
				for (let c = a + 1; c < ds.length; c++) {
					const [p, q] = spots.get(ds[a])!;
					const [p2, q2] = spots.get(ds[c])!;
					if (p !== p2 || q !== q2) continue;
					const keep = bit(ds[a]) | bit(ds[c]);
					const first = strip(p, ALL & ~keep);
					const second = strip(q, ALL & ~keep);
					if (first || second) return true;
				}
			}
		}
		return false;
	};

	const xWing = (): boolean => {
		for (let d = 1; d <= 9; d++) {
			const b = bit(d);
			for (const byRow of [true, false]) {
				const lines = Array.from({ length: 9 }, (_, k) =>
					UNITS[(byRow ? 0 : 9) + k].filter((i) => cand[i] & b).map((i) => (byRow ? COL(i) : ROW(i)))
				);
				for (let a = 0; a < 9; a++) {
					if (lines[a].length !== 2) continue;
					for (let c = a + 1; c < 9; c++) {
						if (lines[c].length !== 2 || lines[c][0] !== lines[a][0] || lines[c][1] !== lines[a][1]) continue;
						let changed = false;
						for (const cross of lines[a]) {
							for (const i of UNITS[(byRow ? 9 : 0) + cross]) {
								const along = byRow ? ROW(i) : COL(i);
								if (along !== a && along !== c) changed = strip(i, b) || changed;
							}
						}
						if (changed) return true;
					}
				}
			}
		}
		return false;
	};

	const steps: Array<[Tier, () => boolean]> = [
		[1, singles],
		[2, lockedCandidates],
		[2, () => nakedSubset(2)],
		[2, hiddenPair],
		[3, () => nakedSubset(3)],
		[3, xWing]
	];

	outer: while (!broken && g.includes(0)) {
		for (const [t, step] of steps) {
			if (t > maxTier) break;
			if (step()) {
				if (t > tier) tier = t;
				if (t > 1) advanced++;
				continue outer;
			}
		}
		break;
	}
	return { solved: !broken && !g.includes(0), tier, advanced, grid: g };
}

// ---- generating ----

export interface SudokuPuzzle {
	level: SudokuLevel;
	/** 81 characters, '.' for an empty square. */
	givens: string;
	solution: string;
	/** Highest technique tier needed. */
	tier: Tier;
}

/** Same seed and level, same puzzle. */
export function generateSudoku(seed: string, level: SudokuLevel): SudokuPuzzle {
	const spec = LEVELS[level];
	const rand = rngFor(seed, 'sudoku', level);
	let best: { p: SudokuPuzzle; key: number } | null = null;

	for (let attempt = 0; attempt < spec.attempts; attempt++) {
		const full = randomFullGrid(rand);
		const puzzle = full.slice();
		let givens = 81;
		const tryRemove = (cells: number[]) => {
			if (givens - cells.length < spec.minGivens || cells.some((k) => !puzzle[k])) return;
			const kept = cells.map((k) => puzzle[k]);
			for (const k of cells) puzzle[k] = 0;
			if (logicSolve(puzzle, spec.maxTier).solved) givens -= cells.length;
			else cells.forEach((k, n) => (puzzle[k] = kept[n]));
		};
		// Remove squares in symmetric pairs (rotated half a turn), the way printed puzzles look.
		for (const i of shuffle(
			Array.from({ length: 41 }, (_, k) => k),
			rand
		))
			tryRemove(i === 40 ? [40] : [i, 80 - i]);
		// Pairs run out while singles still cope, so harder levels then lose single squares,
		// which is where the advanced techniques start to be needed.
		if (spec.maxTier > 1)
			for (const i of shuffle(
				Array.from({ length: 81 }, (_, k) => k),
				rand
			))
				tryRemove([i]);
		const r = logicSolve(puzzle, spec.maxTier);
		const p: SudokuPuzzle = { level, givens: gridString(puzzle), solution: gridString(full), tier: Math.max(1, r.tier) as Tier };
		if (level === 'medium' && p.tier === 2) return p;
		// Higher tier beats more advanced steps beats fewer givens.
		const key = p.tier * 10_000 + Math.min(r.advanced, 99) * 100 + (81 - givens);
		if (!best || key > best.key) best = { p, key };
	}
	return best!.p;
}

/** What the client gets: the givens and a sealed copy of the answer, for offline checking. */
export interface SudokuPublic {
	level: SudokuLevel;
	givens: string;
	sealed: string;
}

export const toSudokuPublic = (p: SudokuPuzzle, seal: (text: string) => string): SudokuPublic => ({
	level: p.level,
	givens: p.givens,
	sealed: seal(p.solution)
});

/** Server-side check: the submitted grid must match the solution exactly. */
export function verifySudoku(entries: unknown, solution: string): { solved: boolean } {
	return { solved: typeof entries === 'string' && entries === solution };
}

/** Squares a digit can't go in: any peer already holding it. */
export function conflicts(cells: readonly number[]): Set<number> {
	const out = new Set<number>();
	for (let i = 0; i < 81; i++) {
		if (!cells[i]) continue;
		for (const p of PEERS[i]) if (cells[p] === cells[i]) out.add(i);
	}
	return out;
}

export const sudokuPeers = (i: number): readonly number[] => PEERS[i];

export const SUDOKU_BUCKETS = ['<5m', '5–10m', '10–20m', '20m+'];

export function sudokuBucket(seconds: number): string {
	if (seconds < 300) return SUDOKU_BUCKETS[0];
	if (seconds < 600) return SUDOKU_BUCKETS[1];
	if (seconds < 1200) return SUDOKU_BUCKETS[2];
	return SUDOKU_BUCKETS[3];
}

export function shareSudoku(number: number, level: SudokuLevel, seconds: number, helped: boolean, appName = 'Puzzlebox'): string {
	return [`${appName} Sudoku #${number} · ${SUDOKU_LEVEL_NAMES[level]}`, `Solved in ${formatTime(seconds)}${helped ? ' with help' : ''}`].join('\n');
}

/** Digits are bits 1-9 of a notes mask. */
export const noteHas = (mask: number, d: number) => (mask & bit(d)) !== 0;
export const noteToggle = (mask: number, d: number) => mask ^ bit(d);
export const noteClear = (mask: number, d: number) => mask & ~bit(d);

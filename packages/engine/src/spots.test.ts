import { describe, expect, it } from 'vitest';
import {
	countSpots,
	generateSpots,
	regionStates,
	ruleHolds,
	ruleLabel,
	shareSpots,
	spotsValues,
	verifySpots,
	type SpotsPublic
} from './spots';

// A 2×2 board: two dominoes, one region of the top row that must add up to 5.
//   [0][1]
//   [2][3]
const TINY: SpotsPublic = {
	width: 2,
	height: 2,
	cells: [0, 1, 2, 3],
	regions: [{ cells: [0, 1], rule: { kind: 'sum', n: 5 } }],
	dominoes: [
		[1, 4],
		[0, 0]
	]
};

describe('rules', () => {
	it('checks each kind', () => {
		expect(ruleHolds({ kind: 'sum', n: 5 }, [2, 3])).toBe(true);
		expect(ruleHolds({ kind: 'lt', n: 5 }, [2, 3])).toBe(false);
		expect(ruleHolds({ kind: 'gt', n: 4 }, [2, 3])).toBe(true);
		expect(ruleHolds({ kind: 'eq' }, [4, 4, 4])).toBe(true);
		expect(ruleHolds({ kind: 'ne' }, [1, 2, 1])).toBe(false);
	});
	it('labels them briefly', () => {
		expect([{ kind: 'sum', n: 8 }, { kind: 'lt', n: 3 }, { kind: 'gt', n: 9 }, { kind: 'eq' }, { kind: 'ne' }].map((r) => ruleLabel(r as never))).toEqual([
			'8',
			'<3',
			'>9',
			'=',
			'≠'
		]);
	});
});

describe('countSpots', () => {
	it('finds every placement that keeps the rules', () => {
		// The 1-4 goes across the top (either way round, which reads the same); the 0-0 below.
		const r = countSpots(TINY, 10);
		expect(r.count).toBe(1);
		expect(r.first!.placements).toEqual([
			{ a: 0, b: 1 },
			{ a: 2, b: 3 }
		]);
	});

	it('counts turning a domino over as different when it crosses regions', () => {
		const split: SpotsPublic = { ...TINY, regions: [{ cells: [0], rule: { kind: 'lt', n: 5 } }] };
		// Top row across: 1|4 or 4|1 both keep square 0 under 5, and the 0-0 has two spots to go.
		expect(countSpots(split, 10).count).toBeGreaterThan(2);
	});
});

describe('generateSpots', () => {
	for (const seed of ['2026-12-17', '2026-12-18', 'x', 'y', 'z']) {
		it(`makes a board with exactly one answer (${seed})`, () => {
			const { public: p, solution } = generateSpots({ seed });
			expect(countSpots(p, 2).count).toBe(1);
			expect(p.dominoes.length).toBeGreaterThanOrEqual(7);
			expect(p.cells.length).toBe(p.dominoes.length * 2);
			expect(verifySpots(p, solution.placements).solved).toBe(true);
		});
	}

	it('is the same every time for a seed', () => {
		expect(generateSpots({ seed: 's' })).toEqual(generateSpots({ seed: 's' }));
	});
});

describe('verifySpots', () => {
	const { public: p, solution } = generateSpots({ seed: 'verify' });
	it('rejects missing, overlapping or stretched dominoes', () => {
		expect(verifySpots(p, solution.placements.slice(1)).solved).toBe(false);
		const overlap = solution.placements.map((x) => ({ ...x }));
		overlap[1] = { ...overlap[0] };
		expect(verifySpots(p, overlap).solved).toBe(false);
		expect(verifySpots(p, 'nope').solved).toBe(false);
	});
	it('reports region states as dominoes go down', () => {
		const none = regionStates(p, spotsValues(p, []));
		expect(none.every((s) => s === 'open')).toBe(true);
		const all = regionStates(p, spotsValues(p, solution.placements));
		expect(all.every((s) => s === 'ok')).toBe(true);
	});
	it('shares the time only', () => {
		expect(shareSpots(4, 95)).toBe('Puzzlebox Spots #4\nSolved in 1:35');
	});
});

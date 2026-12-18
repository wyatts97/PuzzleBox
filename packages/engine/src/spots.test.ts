import { describe, expect, it } from 'vitest';
import {
	countSpots,
	generateSpots,
	regionStates,
	ruleHolds,
	ruleLabel,
	shareSpots,
	solveSpots,
	SPOTS_LEVELS,
	spotsValues,
	verifySpots,
	type SpotsLevel,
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

describe('solveSpots', () => {
	it('finishes boards at every level from the public puzzle alone', () => {
		for (const level of SPOTS_LEVELS) {
			const p = generateSpots({ seed: 'give-up', level }).public;
			expect(verifySpots(p, solveSpots(p)).solved).toBe(true);
		}
	});
	it('says so when there is no answer', () => {
		expect(solveSpots({ ...TINY, regions: [{ cells: [0, 1], rule: { kind: 'sum', n: 12 } }] })).toBeNull();
	});
});

describe('generateSpots', () => {
	const SIZES: Record<SpotsLevel, [number, number]> = { easy: [5, 6], medium: [7, 9], hard: [9, 11] };
	for (const level of SPOTS_LEVELS)
		for (const seed of ['2026-12-17', '2026-12-18', 'x', 'y']) {
			it(`makes a ${level} board with exactly one answer (${seed})`, () => {
				const { public: p, solution } = generateSpots({ seed, level });
				expect(countSpots(p, 2).count).toBe(1);
				expect(p.dominoes.length).toBeGreaterThanOrEqual(SIZES[level][0]);
				expect(p.dominoes.length).toBeLessThanOrEqual(SIZES[level][1]);
				expect(p.cells.length).toBe(p.dominoes.length * 2);
				expect(verifySpots(p, solution.placements).solved).toBe(true);
			});
		}

	it('is the same every time for a seed and level', () => {
		expect(generateSpots({ seed: 's', level: 'hard' })).toEqual(generateSpots({ seed: 's', level: 'hard' }));
	});

	it('makes the levels different boards from one seed', () => {
		const [e, m, h] = SPOTS_LEVELS.map((level) => JSON.stringify(generateSpots({ seed: 's', level }).public));
		expect(new Set([e, m, h]).size).toBe(3);
	});

	it('keeps medium the board Spots made before it had levels', () => {
		// Stored puzzles and past results carry over to medium, so its boards must not change.
		const p = generateSpots({ seed: '2026-12-17' }).public;
		expect(generateSpots({ seed: '2026-12-17', level: 'medium' }).public).toEqual(p);
		expect(fingerprint(p)).toBe(LEGACY_FINGERPRINT);
	});

	it('gets harder to search from easy to hard', () => {
		const median = (level: SpotsLevel) => {
			const nodes = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((seed) => countSpots(generateSpots({ seed, level }).public, 2).nodes);
			return nodes.sort((x, y) => x - y)[3];
		};
		const [e, m, h] = SPOTS_LEVELS.map(median);
		expect(e).toBeLessThan(m);
		expect(m).toBeLessThan(h);
	}, 30_000);
});

/** A short summary of a board: its squares, dominoes and rules. */
function fingerprint(p: SpotsPublic): string {
	return [p.width, p.height, p.cells.join('.'), p.dominoes.map((d) => d.join('')).join('.'), p.regions.map((r) => ruleLabel(r.rule)).join(' ')].join('|');
}
/** Taken from the generator as it was before levels were added. */
const LEGACY_FINGERPRINT = '4|6|2.4.5.6.7.9.10.11.13.14.15.17.18.19.21.22|02.03.05.06.24.25.36.46|6 = 2 9 4 3 <3 = 10 2';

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
	it('shares the level and time only', () => {
		expect(shareSpots(4, 'hard', 95)).toBe('Puzzlebox Spots #4 · Hard\nSolved in 1:35');
	});
});

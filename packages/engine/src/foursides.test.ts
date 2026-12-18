import { describe, expect, it } from 'vitest';
import sidesSeeds from '../data/sides-seeds.json';
import sidesWords from '../data/sides-words.json';
import { rngFor } from './rng';
import { restFrom } from './rotation';
import {
	assignSides,
	generateSides,
	isSeedWord,
	shapeProblem,
	shareSides,
	sideMap,
	sidesHash,
	sidesScore,
	sidesUses,
	sidesWordsFor,
	toSidesPublic,
	verifySides,
	widenSides
} from './foursides';

const SIDES = [
	['c', 'o', 'm'],
	['a', 'e', 'i'],
	['t', 'l', 'n'],
	['p', 'r', 's']
];

describe('shapeProblem', () => {
	const map = sideMap(SIDES);
	it('accepts words that alternate sides', () => {
		expect(shapeProblem('cat', map)).toBeNull();
		expect(shapeProblem('pole', map)).toBeNull();
	});
	it('rejects short words and missing letters', () => {
		expect(shapeProblem('co', map)).toBe('short');
		expect(shapeProblem('cub', map)).toBe('letters');
	});
	it('rejects two letters in a row from one side', () => {
		expect(shapeProblem('moat', map)).toBe('same-side'); // m and o are both on the top side
	});
});

describe('assignSides', () => {
	it('keeps neighbouring letters apart and fills every side with three', () => {
		const words = ['complaint', 'trees'];
		const letters = [...new Set(words.join(''))];
		// 'trees' repeats e: impossible
		expect(assignSides(letters, words, rngFor('t'))).toBeNull();

		const ok = ['clamp', 'pointers'];
		const set = [...new Set(ok.join(''))];
		expect(set).toHaveLength(12);
		const sides = assignSides(set, ok, rngFor('t'))!;
		expect(sides).not.toBeNull();
		expect(sides.map((s) => s.length)).toEqual([3, 3, 3, 3]);
		const map = sideMap(sides);
		for (const w of ok) expect(shapeProblem(w, map)).toBeNull();
	});
});

describe('isSeedWord', () => {
	it('needs 5-10 letters, no doubles, 5-9 distinct', () => {
		expect(isSeedWord('clamp')).toBe(true);
		expect(isSeedWord('letter')).toBe(false);
		expect(isSeedWord('cat')).toBe(false);
	});
});

describe('repeats', () => {
	it('keeps solution words and letters fresh', () => {
		const used: [string, number][] = [];
		for (let day = 0; day < 60; day++) {
			const s = generateSides({ words: sidesWords as string[], seeds: sidesSeeds as string[], seed: `r${day}`, rest: restFrom(used, day) });
			const keys = sidesUses(s);
			expect(keys).toEqual([...s.pair, s.sides.flat().sort().join('')]);
			expect(used.some(([k]) => keys.includes(k))).toBe(false);
			used.push(...keys.map((k): [string, number] => [k, day]));
		}
	});
});

describe('generateSides', () => {
	const seeds = ['clamp', 'pointers', 'lantern', 'grumpy'];
	const dict = [...seeds, 'cot', 'tops', 'stomp', 'pail', 'clan', 'pint', 'mint', 'lint', 'trap', 'plot', 'rope', 'pole'];

	it('builds a board around a two-word solution, the same way every time', () => {
		const a = generateSides({ words: dict, seeds, seed: 's', minWords: 2 });
		const b = generateSides({ words: dict, seeds, seed: 's', minWords: 2 });
		expect(a).toEqual(b);
		expect(a.pair).toEqual(['clamp', 'pointers']);
		expect(a.sides.flat().sort().join('')).toBe([...new Set('clamppointers')].sort().join(''));
		expect(verifySides(a.pair, a).solved).toBe(true);
		for (const w of a.words) expect(shapeProblem(w, sideMap(a.sides))).toBeNull();
	});

	it('only lists playable words', () => {
		const a = generateSides({ words: dict, seeds, seed: 's', minWords: 2 });
		expect(a.words).toEqual(sidesWordsFor([...dict], a.sides).sort());
	});
});

describe('verifySides', () => {
	const sol = { sides: SIDES, words: ['cat', 'tap', 'pole', 'slip'] };
	it('needs chained, accepted words', () => {
		expect(verifySides(['cat', 'tap'], sol)).toEqual({ valid: true, solved: false, used: 4 });
		expect(verifySides(['cat', 'pole'], sol).valid).toBe(false); // pole doesn't start with t
		expect(verifySides(['cat', 'tram'], sol).valid).toBe(false); // not accepted
	});
});

describe('widenSides', () => {
	it('accepts more words on the same board and keeps the ones it had', () => {
		const sol = { sides: SIDES, words: ['cat', 'tap'], pair: ['cat', 'tap'] as [string, string] };
		const wide = widenSides(sol, ['cat', 'tarp', 'moat', 'cub']);
		expect(wide).toEqual({ ...sol, words: ['cat', 'tap'] }); // t-a-r-p: r and p share a side
		expect(widenSides(sol, ['pole', 'cat']).words).toEqual(['cat', 'pole', 'tap']);
		expect(verifySides(['cat', 'tap', 'pole'], widenSides(sol, ['pole'])).valid).toBe(true);
	});
});

describe('scoring and sharing', () => {
	it('rewards fewer words', () => {
		expect(sidesScore(2)).toBe(6);
		expect(sidesScore(5)).toBe(3);
		expect(sidesScore(12)).toBe(1);
	});
	it('hides the words when sharing', () => {
		const text = shareSides(9, ['clamp', 'pointers']);
		expect(text).toMatch(/^Puzzlebox Four Sides #9\nSolved in 2 words/);
		expect(text).not.toMatch(/clamp/);
	});
	it('hashes answers with the date as salt', () => {
		const pub = toSidesPublic({ sides: SIDES, words: ['cot'], pair: ['cot', 'tops'] }, '2026-12-17');
		expect(pub.hashes).toEqual([sidesHash('cot', '2026-12-17')]);
		expect(pub).not.toHaveProperty('pair');
	});
});

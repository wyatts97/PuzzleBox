import { describe, expect, it } from 'vitest';
import { longestRested, neverUsed, restFrom } from './rotation';

const list = Array.from({ length: 60 }, (_, i) => `item${i}`);
const same = (s: string) => s;

/** Deals a day at a time, like the server does. */
function deal(items: string[], days: number, past: [string, number][] = []): [string, number][] {
	const used = [...past];
	for (let i = 0; i < days; i++) used.push([longestRested(items, same, restFrom(used, used.length), 's')[0], used.length]);
	return used;
}

describe('longestRested', () => {
	it('uses everything once before anything comes back', () => {
		const keys = deal(list, 120).map(([k]) => k);
		expect(new Set(keys.slice(0, 60)).size).toBe(60);
		expect(keys.slice(60)).toEqual(keys.slice(0, 60));
	});
	it('plays new items first and repeats nothing recent when the list changes', () => {
		const past = deal(list, 90);
		const changed = [...list.slice(5), 'new1', 'new2', 'new3'];
		const next = deal(changed, 40, past).slice(90).map(([k]) => k);
		expect(next.slice(0, 3).sort()).toEqual(['new1', 'new2', 'new3']);
		const recent = new Set(past.slice(-40).map(([k]) => k));
		// Before the fix, shuffling again brought many of these back.
		expect(next.slice(0, 15).filter((k) => recent.has(k))).toEqual([]);
	});
	it('keeps unused items in the same order as others come and go', () => {
		const before = longestRested(list, same, neverUsed, 's');
		expect(longestRested([...list, 'extra'].reverse(), same, neverUsed, 's').filter((k) => k !== 'extra')).toEqual(before);
		expect(longestRested(list, same, neverUsed, 'other')).not.toEqual(before);
	});
	it('looks both ways for puzzles made late', () => {
		const rest = restFrom([['a', 10], ['a', 100], ['b', 40]], 90);
		expect([rest('a'), rest('b'), rest('c')]).toEqual([10, 50, Infinity]);
	});
});

/**
 * Picking from a list that grows: Fiver's words, Weave's themes, Wordwheel's letters and so on.
 *
 * Shuffling a list and walking through it repeats recent picks as soon as anything is added or
 * removed, because the whole order changes. So these games look at what past puzzles really used.
 */
import { cyrb53 } from './rng';

/** Days between the puzzle being made and the nearest one that used this, or Infinity if none did. */
export type Rest = (key: string) => number;

export const neverUsed: Rest = () => Infinity;

/** Counts days both ways: a puzzle made late for the archive shouldn't match the week after it either. */
export function restFrom(uses: Iterable<readonly [key: string, day: number]>, day: number): Rest {
	const nearest = new Map<string, number>();
	for (const [key, used] of uses) nearest.set(key, Math.min(nearest.get(key) ?? Infinity, Math.abs(day - used)));
	return (key) => nearest.get(key) ?? Infinity;
}

/**
 * Never used first, then whatever has rested longest. Ties are in an order that depends only on
 * the seed and each item's own key, so it doesn't move when other items come and go.
 */
export function longestRested<T>(items: readonly T[], keyOf: (item: T) => string, rest: Rest, seed: string): T[] {
	return items
		.map((item) => ({ item, rest: rest(keyOf(item)), tie: cyrb53(`${seed}:${keyOf(item)}`) }))
		.sort((a, b) => (a.rest === b.rest ? a.tie - b.tie : b.rest > a.rest ? 1 : -1))
		.map((x) => x.item);
}

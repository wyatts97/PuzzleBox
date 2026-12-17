/**
 * Spots: place every domino on the board so each coloured region's rule holds
 * (its spots add up to a number, stay under or over one, all match, or all
 * differ). Boards are made by laying random dominoes, grouping squares into
 * regions, and writing rules that fit; rules are then tightened until exactly
 * one placement works.
 */
import { formatTime, pocketBucket, POCKET_BUCKETS } from './pocket';
import { rngFor, shuffle } from './rng';

/** Spots on one half of a domino. */
export const SPOTS_MAX = 6;

export type SpotsRule =
	| { kind: 'sum'; n: number }
	| { kind: 'lt'; n: number }
	| { kind: 'gt'; n: number }
	| { kind: 'eq' }
	| { kind: 'ne' };

export interface SpotsRegion {
	/** Board squares (row * width + col). */
	cells: number[];
	rule: SpotsRule;
}

export interface SpotsPublic {
	width: number;
	height: number;
	/** The board's squares, in reading order. */
	cells: number[];
	/** Squares not in any region have no rule. */
	regions: SpotsRegion[];
	/** The dominoes to place, [a, b] with a <= b. */
	dominoes: Array<[number, number]>;
}

/** One domino on the board: its first half on square `a`, its second on `b`. */
export interface SpotsPlacement {
	a: number;
	b: number;
}

export interface SpotsSolution {
	/** Indexed like `dominoes`. */
	placements: SpotsPlacement[];
}

export const ruleLabel = (r: SpotsRule): string =>
	r.kind === 'sum' ? String(r.n) : r.kind === 'lt' ? `<${r.n}` : r.kind === 'gt' ? `>${r.n}` : r.kind === 'eq' ? '=' : '≠';

export const ruleText = (r: SpotsRule): string =>
	r.kind === 'sum'
		? `Adds up to ${r.n}`
		: r.kind === 'lt'
			? `Adds up to less than ${r.n}`
			: r.kind === 'gt'
				? `Adds up to more than ${r.n}`
				: r.kind === 'eq'
					? 'All the same'
					: 'All different';

/** Whether a fully covered region's spots obey its rule. */
export function ruleHolds(rule: SpotsRule, values: readonly number[]): boolean {
	const sum = values.reduce((a, b) => a + b, 0);
	switch (rule.kind) {
		case 'sum':
			return sum === rule.n;
		case 'lt':
			return sum < rule.n;
		case 'gt':
			return sum > rule.n;
		case 'eq':
			return values.every((v) => v === values[0]);
		case 'ne':
			return new Set(values).size === values.length;
	}
}

/** Whether a partly covered region could still work out. */
function ruleCouldHold(rule: SpotsRule, values: readonly number[], open: number): boolean {
	const sum = values.reduce((a, b) => a + b, 0);
	switch (rule.kind) {
		case 'sum':
			return sum <= rule.n && sum + SPOTS_MAX * open >= rule.n;
		case 'lt':
			return sum < rule.n;
		case 'gt':
			return sum + SPOTS_MAX * open > rule.n;
		case 'eq':
			return values.every((v) => v === values[0]);
		case 'ne':
			return new Set(values).size === values.length;
	}
}

const adjacent = (a: number, b: number, width: number) =>
	(Math.abs(a - b) === 1 && Math.floor(a / width) === Math.floor(b / width)) || Math.abs(a - b) === width;

// ---- solving ----

/** Counts placements that satisfy every rule (a turned-over domino that changes nothing counts once), stopping at `limit`. */
export function countSpots(p: SpotsPublic, limit = 2): { count: number; first: SpotsSolution | null } {
	const present = new Set(p.cells);
	const regionOf = new Map<number, number>();
	p.regions.forEach((r, ri) => r.cells.forEach((c) => regionOf.set(c, ri)));
	const value = new Map<number, number>();
	const used = new Array<boolean>(p.dominoes.length).fill(false);
	const placed: SpotsPlacement[] = new Array(p.dominoes.length);
	let count = 0;
	let first: SpotsSolution | null = null;

	const regionOk = (cell: number) => {
		const ri = regionOf.get(cell);
		if (ri === undefined) return true;
		const r = p.regions[ri];
		const vals: number[] = [];
		for (const c of r.cells) if (value.has(c)) vals.push(value.get(c)!);
		return ruleCouldHold(r.rule, vals, r.cells.length - vals.length);
	};

	const go = (from: number): boolean => {
		let k = from;
		while (k < p.cells.length && value.has(p.cells[k])) k++;
		if (k === p.cells.length) {
			count++;
			if (!first) first = { placements: placed.map((x) => ({ ...x })) };
			return count >= limit;
		}
		const cell = p.cells[k];
		// The first open square in reading order pairs with the square to its right or below.
		for (const partner of [cell % p.width < p.width - 1 ? cell + 1 : -1, cell + p.width]) {
			if (partner < 0 || !present.has(partner) || value.has(partner)) continue;
			// A domino lying inside one region (or outside all of them) reads the same either way round,
			// so turning it over isn't a different answer.
			const oneWay = regionOf.get(cell) === regionOf.get(partner);
			for (let d = 0; d < p.dominoes.length; d++) {
				if (used[d]) continue;
				const [x, y] = p.dominoes[d];
				for (const flip of x === y || oneWay ? [false] : [false, true]) {
					value.set(cell, flip ? y : x);
					value.set(partner, flip ? x : y);
					if (regionOk(cell) && regionOk(partner)) {
						used[d] = true;
						placed[d] = flip ? { a: partner, b: cell } : { a: cell, b: partner };
						if (go(k + 1)) return true;
						used[d] = false;
					}
					value.delete(cell);
					value.delete(partner);
				}
			}
		}
		return false;
	};
	go(0);
	return { count, first };
}

// ---- generating ----

export interface SpotsOptions {
	seed: string;
	/** Board size the dominoes are laid inside. */
	width?: number;
	height?: number;
}

export interface SpotsPuzzle {
	public: SpotsPublic;
	solution: SpotsSolution;
}

/** Same seed, same puzzle. */
export function generateSpots(opts: SpotsOptions): SpotsPuzzle {
	const { width = 6, height = 6 } = opts;
	const rand = rngFor(opts.seed, 'spots');
	const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)];

	for (let attempt = 0; attempt < 300; attempt++) {
		const n = 7 + Math.floor(rand() * 3); // 7 to 9 dominoes

		// 1. Lay dominoes edge to edge from the middle outwards.
		const taken = new Set<number>();
		const pairs: Array<[number, number]> = [];
		const fits = (a: number, b: number) => !taken.has(a) && !taken.has(b);
		const neighbours = (c: number) => {
			const out: number[] = [];
			const r = Math.floor(c / width);
			const col = c % width;
			if (col > 0) out.push(c - 1);
			if (col < width - 1) out.push(c + 1);
			if (r > 0) out.push(c - width);
			if (r < height - 1) out.push(c + width);
			return out;
		};
		const start = Math.floor(height / 2) * width + Math.floor(width / 2) - 1;
		pairs.push([start, start + 1]);
		taken.add(start).add(start + 1);
		while (pairs.length < n) {
			const options: Array<[number, number]> = [];
			for (const c of taken)
				for (const a of neighbours(c)) for (const b of neighbours(a)) if (a !== b && fits(a, b) && !taken.has(a)) options.push([a, b]);
			if (!options.length) break;
			const [a, b] = pick(options);
			pairs.push([a, b]);
			taken.add(a).add(b);
		}
		if (pairs.length < n) continue;

		// 2. Hand out distinct dominoes from a double-six set.
		const set: Array<[number, number]> = [];
		for (let a = 0; a <= SPOTS_MAX; a++) for (let b = a; b <= SPOTS_MAX; b++) set.push([a, b]);
		const dominoes = shuffle(set, rand).slice(0, n);
		const value = new Map<number, number>();
		pairs.forEach(([a, b], i) => {
			const [x, y] = rand() < 0.5 ? dominoes[i] : [dominoes[i][1], dominoes[i][0]];
			value.set(a, x);
			value.set(b, y);
		});

		// 3. Group squares into small regions. Some grow only through matching spots, for "all the same" rules.
		const free = new Set(taken);
		const groups: number[][] = [];
		for (const seedCell of shuffle([...taken], rand)) {
			if (!free.has(seedCell)) continue;
			const size = pick([2, 2, 2, 3, 3, 3, 4, 4]);
			const matching = rand() < 0.3;
			const group = [seedCell];
			free.delete(seedCell);
			while (group.length < size) {
				const frontier = [...new Set(group.flatMap(neighbours))].filter(
					(c) => free.has(c) && (!matching || value.get(c) === value.get(seedCell))
				);
				if (!frontier.length) break;
				const next = pick(frontier);
				group.push(next);
				free.delete(next);
			}
			groups.push(group);
		}

		// 4. A rule for each region that the laid dominoes obey. Some squares get no rule at all.
		type Draft = { cells: number[]; rule: SpotsRule | null };
		const drafts: Draft[] = groups.map((cells) => {
			const vals = cells.map((c) => value.get(c)!);
			const sum = vals.reduce((a, b) => a + b, 0);
			const roll = rand();
			if (cells.length >= 2 && vals.every((v) => v === vals[0])) return { cells, rule: { kind: 'eq' } };
			if (cells.length <= 2 && roll < 0.15) return { cells, rule: null };
			if (cells.length >= 2 && new Set(vals).size === vals.length && roll < 0.4) return { cells, rule: { kind: 'ne' } };
			if (roll < 0.75) {
				const slack = 1 + Math.floor(rand() * 2);
				if (rand() < 0.5 && sum - slack >= 0) return { cells, rule: { kind: 'gt', n: sum - slack } };
				if (sum + slack <= SPOTS_MAX * cells.length) return { cells, rule: { kind: 'lt', n: sum + slack } };
			}
			return { cells, rule: { kind: 'sum', n: sum } };
		});

		const board = (): SpotsPublic => ({
			width,
			height,
			cells: [...taken].sort((a, b) => a - b),
			regions: drafts.filter((d) => d.rule).map((d) => ({ cells: d.cells.slice().sort((a, b) => a - b), rule: d.rule! })),
			dominoes: dominoes.map(([a, b]) => [a, b] as [number, number])
		});

		// 5. Tighten rules until one answer is left: first pull an under or over rule to within one
		//    of the real total, and only then turn a loose rule into an exact sum.
		const sumOf = (d: Draft) => d.cells.reduce((s, c) => s + value.get(c)!, 0);
		let solved = countSpots(board(), 2);
		while (solved.count > 1) {
			const slack = drafts.filter(
				(d) => (d.rule?.kind === 'lt' && d.rule.n > sumOf(d) + 1) || (d.rule?.kind === 'gt' && d.rule.n < sumOf(d) - 1)
			);
			if (slack.length) {
				const d = pick(slack);
				const rule = d.rule as { kind: 'lt' | 'gt'; n: number };
				d.rule = { kind: rule.kind, n: rule.kind === 'lt' ? sumOf(d) + 1 : sumOf(d) - 1 };
			} else {
				const loose = drafts.filter((d) => !d.rule || d.rule.kind === 'lt' || d.rule.kind === 'gt' || d.rule.kind === 'ne');
				if (!loose.length) break;
				pick(loose).rule = { kind: 'sum', n: 0 };
				for (const d of drafts) if (d.rule?.kind === 'sum') d.rule.n = sumOf(d);
			}
			solved = countSpots(board(), 2);
		}
		if (solved.count !== 1) continue;

		const pub = crop(board());
		const solution = countSpots(pub, 1).first!;
		// Dominoes are listed in a tidy order, not the order they were laid.
		return { public: pub, solution };
	}
	throw new Error('Could not make a Spots board.');
}

/** Trims empty rows and columns around the board and sorts the dominoes. */
function crop(p: SpotsPublic): SpotsPublic {
	const rows = p.cells.map((c) => Math.floor(c / p.width));
	const cols = p.cells.map((c) => c % p.width);
	const r0 = Math.min(...rows);
	const c0 = Math.min(...cols);
	const width = Math.max(...cols) - c0 + 1;
	const height = Math.max(...rows) - r0 + 1;
	const move = (c: number) => (Math.floor(c / p.width) - r0) * width + (c % p.width) - c0;
	return {
		width,
		height,
		cells: p.cells.map(move),
		regions: p.regions.map((r) => ({ cells: r.cells.map(move), rule: r.rule })),
		dominoes: p.dominoes.slice().sort((x, y) => x[0] - y[0] || x[1] - y[1])
	};
}

// ---- checking ----

/** Spots on each covered square, from a set of placements (missing ones skipped). */
export function spotsValues(p: SpotsPublic, placements: ReadonlyArray<SpotsPlacement | null | undefined>): Map<number, number> {
	const value = new Map<number, number>();
	placements.forEach((pl, d) => {
		if (!pl) return;
		value.set(pl.a, p.dominoes[d][0]);
		value.set(pl.b, p.dominoes[d][1]);
	});
	return value;
}

/** For each region: 'open' until it's fully covered, then 'ok' or 'broken'. */
export function regionStates(p: SpotsPublic, value: ReadonlyMap<number, number>): Array<'open' | 'ok' | 'broken'> {
	return p.regions.map((r) => {
		if (!r.cells.every((c) => value.has(c))) return 'open';
		return ruleHolds(
			r.rule,
			r.cells.map((c) => value.get(c)!)
		)
			? 'ok'
			: 'broken';
	});
}

/** Server-side check. Any placement that uses every domino once, covers the board and keeps every rule wins. */
export function verifySpots(p: SpotsPublic, placements: unknown): { solved: boolean } {
	if (!Array.isArray(placements) || placements.length !== p.dominoes.length) return { solved: false };
	const present = new Set(p.cells);
	const covered = new Set<number>();
	for (const pl of placements) {
		const a = Number(pl?.a);
		const b = Number(pl?.b);
		if (!present.has(a) || !present.has(b) || !adjacent(a, b, p.width) || covered.has(a) || covered.has(b)) return { solved: false };
		covered.add(a).add(b);
	}
	if (covered.size !== p.cells.length) return { solved: false };
	const value = spotsValues(p, placements as SpotsPlacement[]);
	return { solved: regionStates(p, value).every((s) => s === 'ok') };
}

export const SPOTS_BUCKETS = POCKET_BUCKETS;
export const spotsBucket = pocketBucket;

export function shareSpots(number: number, seconds: number, appName = 'Puzzlebox'): string {
	return [`${appName} Spots #${number}`, `Solved in ${formatTime(seconds)}`].join('\n');
}

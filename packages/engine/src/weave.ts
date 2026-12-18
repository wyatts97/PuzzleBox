/**
 * Weave: trace themed words through a letter grid until every letter is used once.
 * One word, the thread, names the theme and runs from one side of the grid to the other.
 *
 * Generation works shape first: the empty grid is cut into paths whose lengths match the
 * chosen words, then the letters are written along them. That keeps it quick, because the
 * letters never constrain the shapes.
 */
import { rngFor, shuffle } from './rng';
import { longestRested, type Rest } from './rotation';
import { wheelHash } from './wordwheel';
import { pocketScore, formatTime } from './pocket';

export const WEAVE_COLS = 6;
export const WEAVE_ROWS = 8;
const CELLS = WEAVE_COLS * WEAVE_ROWS;
/** Ordinary words found for each hint. */
export const WEAVE_PER_HINT = 3;
export const WEAVE_MIN_WORD = 4;

export interface WeaveTheme {
	title: string;
	/** The thread: a word or phrase with no spaces. */
	span: string;
	clue: string;
	/** Words the grid can use. */
	words: string[];
	/** Every member of the theme, used to keep near misses out of the grid. */
	all: string[];
}

export interface WeaveSolution {
	title: string;
	clue: string;
	/** 48 letters, row by row. */
	letters: string;
	/** The thread comes first. */
	words: string[];
	/** Cells of each word, in order. */
	paths: number[][];
}

const rc = (i: number) => [Math.floor(i / WEAVE_COLS), i % WEAVE_COLS] as const;

export function weaveNeighbours(i: number): number[] {
	const [r, c] = rc(i);
	const out: number[] = [];
	for (let dr = -1; dr <= 1; dr++)
		for (let dc = -1; dc <= 1; dc++) {
			const nr = r + dr;
			const nc = c + dc;
			if ((dr || dc) && nr >= 0 && nr < WEAVE_ROWS && nc >= 0 && nc < WEAVE_COLS) out.push(nr * WEAVE_COLS + nc);
		}
	return out;
}
const NEIGHBOURS = Array.from({ length: CELLS }, (_, i) => weaveNeighbours(i));

/** A diagonal step is the corner it crosses plus its slant; two slants on one corner would cross. */
function diagonal(a: number, b: number): [corner: number, slant: number] | null {
	const [ar, ac] = rc(a);
	const [br, bc] = rc(b);
	if (ar === br || ac === bc) return null;
	return [Math.min(ar, br) * WEAVE_COLS + Math.min(ac, bc), (ar - br) * (ac - bc) > 0 ? 1 : 2];
}

/** The path crosses from the left edge to the right, or from the top to the bottom. */
export function spansGrid(path: readonly number[]): boolean {
	const rows = path.map((i) => rc(i)[0]);
	const cols = path.map((i) => rc(i)[1]);
	return (cols.includes(0) && cols.includes(WEAVE_COLS - 1)) || (rows.includes(0) && rows.includes(WEAVE_ROWS - 1));
}

/** Cuts the grid into paths of the given lengths, the first of which spans it. */
function cutGrid(lengths: readonly number[], rand: () => number): number[][] | null {
	const used = new Array<boolean>(CELLS).fill(false);
	const slants = new Map<number, number>();
	const paths: number[][] = [];
	let steps = 0;
	const LIMIT = 40_000;

	/** Every empty region must be exactly fillable by some of the lengths still to place. */
	const feasible = (left: readonly number[]): boolean => {
		const sums = new Set([0]);
		for (const l of left) for (const s of [...sums]) sums.add(s + l);
		const seen = new Set<number>();
		for (let i = 0; i < CELLS; i++) {
			if (used[i] || seen.has(i)) continue;
			const todo = [i];
			seen.add(i);
			let size = 0;
			while (todo.length) {
				size++;
				for (const n of NEIGHBOURS[todo.pop()!]) if (!used[n] && !seen.has(n)) seen.add(n), todo.push(n);
			}
			if (!sums.has(size)) return false;
		}
		return true;
	};

	const walk = (path: number[], length: number, accept: (p: number[]) => boolean): boolean => {
		if (++steps > LIMIT) return false;
		if (path.length === length) return accept(path);
		const last = path[path.length - 1];
		for (const n of shuffle(NEIGHBOURS[last], rand)) {
			if (used[n]) continue;
			const d = diagonal(last, n);
			if (d && slants.get(d[0]) === 3 - d[1]) continue;
			used[n] = true;
			if (d) slants.set(d[0], d[1]);
			path.push(n);
			if (walk(path, length, accept)) return true;
			path.pop();
			used[n] = false;
			if (d) slants.delete(d[0]);
			if (steps > LIMIT) return false;
		}
		return false;
	};

	const fill = (left: number[]): boolean => {
		if (!left.length) return true;
		const start = used.indexOf(false);
		for (const length of shuffle([...new Set(left)], rand)) {
			const rest = left.slice();
			rest.splice(rest.indexOf(length), 1);
			used[start] = true;
			const ok = walk([start], length, (p) => {
				if (!feasible(rest)) return false;
				paths.push(p.slice());
				if (fill(rest)) return true;
				paths.pop();
				return false;
			});
			if (ok) return true;
			used[start] = false;
			if (steps > LIMIT) return false;
		}
		return false;
	};

	const [span, ...rest] = lengths;
	const down = span >= WEAVE_ROWS && rand() < 0.6;
	const start = down ? Math.floor(rand() * WEAVE_COLS) : Math.floor(rand() * WEAVE_ROWS) * WEAVE_COLS;
	used[start] = true;
	const ok = walk([start], span, (p) => {
		if (!spansGrid(p) || !feasible(rest)) return false;
		paths.push(p.slice());
		if (fill(rest)) return true;
		paths.pop();
		return false;
	});
	return ok ? paths : null;
}

/** Four to nine words that fill what the thread leaves, leaning towards six or seven. */
function chooseWords(words: readonly string[], target: number, rand: () => number): string[] | null {
	for (let i = 0; i < 400; i++) {
		const out: string[] = [];
		let sum = 0;
		for (const w of shuffle(words, rand)) {
			if (sum + w.length > target || out.some((x) => x.startsWith(w) || w.startsWith(x))) continue;
			out.push(w);
			sum += w.length;
			if (sum === target) break;
		}
		const enough = i < 200 ? 5 : 4;
		if (sum === target && out.length >= enough && out.length <= 9) return out;
	}
	return null;
}

interface TrieNode {
	end: boolean;
	next: Map<string, TrieNode>;
}

/** The part of a dictionary worth searching for: long words almost never fit a grid and only cost memory. */
export const weaveWords = (dict: readonly string[]): string[] => dict.filter((w) => w.length >= WEAVE_MIN_WORD && w.length <= 10);

export function buildTrie(words: readonly string[]): TrieNode {
	const root: TrieNode = { end: false, next: new Map() };
	for (const w of words) {
		let node = root;
		for (const ch of w) {
			let n = node.next.get(ch);
			if (!n) node.next.set(ch, (n = { end: false, next: new Map() }));
			node = n;
		}
		node.end = true;
	}
	return root;
}

/** Every word from the trie that can be traced through neighbouring letters, each letter once. */
export function wordsInGrid(letters: string, trie: TrieNode): Set<string> {
	const found = new Set<string>();
	const used = new Array<boolean>(letters.length).fill(false);
	const step = (i: number, node: TrieNode, word: string) => {
		const n = node.next.get(letters[i]);
		if (!n) return;
		const w = word + letters[i];
		if (n.end) found.add(w);
		used[i] = true;
		for (const j of NEIGHBOURS[i]) if (!used[j]) step(j, n, w);
		used[i] = false;
	};
	for (let i = 0; i < letters.length; i++) step(i, trie, '');
	return found;
}

/** Ordinary words in the grid: everything from the trie that isn't an answer. */
export const weaveExtras = (letters: string, answers: readonly string[], trie: TrieNode): string[] =>
	[...wordsInGrid(letters, trie)].filter((w) => w.length >= WEAVE_MIN_WORD && !answers.includes(w)).sort();

export interface WeaveOptions {
	themes: readonly WeaveTheme[];
	/** Ordinary words, which earn hints. */
	trie: TrieNode;
	secret: string;
	day: number;
	/** By thread, as in `weaveKey`. A theme only comes back once every other one has been used. */
	rest: Rest;
}

export interface WeavePuzzle extends WeaveSolution {
	/** Ordinary words in the grid that aren't part of the theme. */
	extras: string[];
}

/** What marks a theme as used: its thread, which no other theme shares and every stored puzzle has. */
export const weaveKey = (solution: Pick<WeaveSolution, 'words'>): string => solution.words[0];

export function generateWeave({ themes, trie, secret, day, rest }: WeaveOptions): WeavePuzzle {
	const next = longestRested(themes, (t) => t.span, rest, `${secret}:weave`).slice(0, 4);
	for (const [skip, theme] of next.entries()) {
		const rand = rngFor(secret, 'weave', String(day), String(skip));
		let fallback: WeavePuzzle | null = null;
		for (let tries = 0; tries < 60; tries++) {
			const chosen = chooseWords(theme.words, CELLS - theme.span.length, rand);
			if (!chosen) break;
			const words = [theme.span, ...chosen];
			const cut = cutGrid(words.map((w) => w.length), rand);
			if (!cut) continue;

			// Any word of the right length can take a path, in either direction.
			const letters = new Array<string>(CELLS).fill('');
			const paths: number[][] = [];
			const spare = cut.slice(1);
			words.forEach((w, i) => {
				const p = i === 0 ? cut[0] : spare.splice(spare.findIndex((q) => q.length === w.length), 1)[0];
				const path = rand() < 0.5 ? p : p.slice().reverse();
				path.forEach((cell, k) => (letters[cell] = w[k]));
				paths.push(path);
			});

			const grid = letters.join('');
			const extras = weaveExtras(grid, words, trie);
			const puzzle = { title: theme.title, clue: theme.clue, letters: grid, words, paths, extras };
			// A theme word that isn't an answer would be maddening to find.
			if (theme.all.some((w) => !words.includes(w) && extras.includes(w)) || extras.length < 4 * WEAVE_PER_HINT) {
				fallback ??= puzzle;
				continue;
			}
			return puzzle;
		}
		if (fallback) return fallback;
	}
	throw new Error('Could not make a Weave puzzle');
}

export interface WeavePublic {
	clue: string;
	letters: string;
	/** Words to find, counting the thread. */
	count: number;
	/** Salted hashes of the ordinary words that earn hints. */
	extras: string[];
	/** The title, words and paths, sealed like Fiver's answer. */
	sealed: string;
}

const hashExtras = (extras: readonly string[], salt: string): string[] => extras.map((w) => wheelHash(w, salt)).sort();

/** A stored puzzle with its ordinary words looked up again, for when the word list has changed. */
export const refreshWeave = <T extends Pick<WeavePublic, 'letters'>>(pub: T, answers: readonly string[], salt: string, trie: TrieNode) => ({
	...pub,
	extras: hashExtras(weaveExtras(pub.letters, answers, trie), salt)
});

export function toWeavePublic(p: WeavePuzzle, salt: string, seal: (s: string) => string): WeavePublic {
	return {
		clue: p.clue,
		letters: p.letters,
		count: p.words.length,
		extras: hashExtras(p.extras, salt),
		sealed: seal(JSON.stringify({ title: p.title, words: p.words, paths: p.paths }))
	};
}

/** Neighbouring cells, each used once. */
export const validTrace = (path: readonly number[]): boolean =>
	new Set(path).size === path.length && path.every((c, i) => i === 0 || NEIGHBOURS[path[i - 1]]?.includes(c));

export function verifyWeave(found: readonly string[], solution: Pick<WeaveSolution, 'words'>): { solved: boolean } {
	const set = new Set(found);
	return { solved: set.size === solution.words.length && solution.words.every((w) => set.has(w)) };
}

/** Fastest first, with any use of hints ranked after every clean solve. */
export const weaveScore = (seconds: number, hints: number): number => pocketScore(seconds, hints > 0);

export const WEAVE_BUCKETS = ['<2m', '2–5m', '5–10m', '10m+'];
export const weaveBucket = (seconds: number): string => WEAVE_BUCKETS[seconds < 120 ? 0 : seconds < 300 ? 1 : seconds < 600 ? 2 : 3];

export function shareWeave(number: number, clue: string, count: number, hints: number, seconds: number, appName = 'Puzzlebox'): string {
	const help = hints ? `${hints} ${hints === 1 ? 'hint' : 'hints'}` : 'no hints';
	return [`${appName} Weave #${number}`, `“${clue}”`, `${count} words in ${formatTime(seconds)}, ${help}`].join('\n');
}

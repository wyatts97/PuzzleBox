/**
 * Fiver: guess a hidden five-letter word in six tries. Each guess marks every
 * letter as a hit (right letter, right spot), near (in the word, elsewhere)
 * or miss.
 */
import { dayNumber } from './date';
import { rngFor, shuffle } from './rng';

export type Mark = 'hit' | 'near' | 'miss';

export const FIVER_LENGTH = 5;
export const FIVER_GUESSES = 6;

const WORD_RE = /^[a-z]{5}$/;

/** Two-pass scoring so repeated letters are only marked as often as they occur. */
export function scoreGuess(guess: string, answer: string): Mark[] {
	const marks: Mark[] = Array.from({ length: guess.length }, () => 'miss');
	const remaining: Record<string, number> = {};
	for (let i = 0; i < answer.length; i++) {
		if (guess[i] === answer[i]) marks[i] = 'hit';
		else remaining[answer[i]] = (remaining[answer[i]] ?? 0) + 1;
	}
	for (let i = 0; i < guess.length; i++) {
		if (marks[i] === 'hit') continue;
		const c = guess[i];
		if ((remaining[c] ?? 0) > 0) {
			marks[i] = 'near';
			remaining[c]--;
		}
	}
	return marks;
}

/**
 * Deterministic daily answer. The answer list is shuffled once per full cycle
 * (seeded by the instance secret), so no word repeats until all have been used.
 */
export function pickFiverAnswer(answers: readonly string[], date: string, secret: string): string {
	if (answers.length === 0) throw new Error('empty answer list');
	const n = Math.max(0, dayNumber(date) - 1);
	const cycle = Math.floor(n / answers.length);
	const order = shuffle(answers, rngFor(secret, 'fiver', String(cycle)));
	return order[n % answers.length];
}

/**
 * Light obfuscation so the answer isn't readable at a glance in network logs.
 * It is NOT security: the client must be able to unseal it to play offline.
 * Score integrity comes from the server replaying the guesses (replayFiver).
 */
export function sealWord(word: string, key: string): string {
	let out = '';
	for (let i = 0; i < word.length; i++) {
		const code = (word.charCodeAt(i) ^ key.charCodeAt(i % key.length) ^ (i * 31)) & 0xff;
		out += code.toString(16).padStart(2, '0');
	}
	return out;
}

export function unsealWord(sealed: string, key: string): string {
	let out = '';
	for (let i = 0; i < sealed.length / 2; i++) {
		const code = parseInt(sealed.slice(i * 2, i * 2 + 2), 16);
		out += String.fromCharCode((code ^ key.charCodeAt(i % key.length) ^ (i * 31)) & 0xff);
	}
	return out;
}

export interface FiverReplay {
	valid: boolean;
	solved: boolean;
	used: number;
}

/** Server-side check of a submitted game: guesses are well-formed and the result follows from them. */
export function replayFiver(guesses: readonly string[], answer: string): FiverReplay {
	const used = guesses.length;
	const wellFormed = used <= FIVER_GUESSES && guesses.every((g) => WORD_RE.test(g));
	const solvedAt = guesses.indexOf(answer);
	// Nothing may follow the winning guess.
	const valid = wellFormed && (solvedAt === -1 || solvedAt === used - 1);
	return { valid, solved: valid && solvedAt !== -1, used };
}

export function fiverScore(r: FiverReplay): number {
	return r.solved ? FIVER_GUESSES + 1 - r.used : 0;
}

/**
 * Share text is plain text, so it can't carry SVG. The app uses no emoji, so these are
 * geometric text characters that phones don't swap for emoji: ■ right spot, ▣ wrong spot, □ not in word.
 */
export const SHARE_MARKS: Record<Mark, string> = { hit: '■', near: '▣', miss: '□' };

export function shareFiver(number: number, guesses: readonly string[], answer: string, appName = 'Puzzlebox'): string {
	const solved = guesses.includes(answer);
	const rows = guesses.map((g) => scoreGuess(g, answer).map((m) => SHARE_MARKS[m]).join(''));
	return [`${appName} Fiver #${number} ${solved ? guesses.length : 'X'}/${FIVER_GUESSES}`, '', ...rows].join('\n');
}

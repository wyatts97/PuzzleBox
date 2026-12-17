import { describe, expect, it } from 'vitest';
import { pickFiverAnswer, replayFiver, scoreGuess, sealWord, shareFiver, unsealWord, fiverScore } from './fiver';

describe('scoreGuess', () => {
	it('marks hits, nears and misses', () => {
		expect(scoreGuess('crane', 'react')).toEqual(['near', 'near', 'hit', 'miss', 'near']);
		expect(scoreGuess('react', 'react')).toEqual(['hit', 'hit', 'hit', 'hit', 'hit']);
	});

	it('does not over-count repeated letters', () => {
		// answer has one "l"; the hit uses it, so the other "l" is a miss
		expect(scoreGuess('llama', 'plank')).toEqual(['miss', 'hit', 'hit', 'miss', 'miss']);
		// three "e"s guessed, one in the answer and none in place: only the first is near
		expect(scoreGuess('eerie', 'alert')).toEqual(['near', 'miss', 'near', 'miss', 'miss']);
	});
});

describe('pickFiverAnswer', () => {
	const list = ['apple', 'brick', 'crane', 'dwell', 'eagle'];

	it('is deterministic per date and secret', () => {
		expect(pickFiverAnswer(list, '2026-03-01', 's')).toBe(pickFiverAnswer(list, '2026-03-01', 's'));
	});

	it('uses every word once per cycle', () => {
		const days = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04', '2026-01-05'];
		const picked = days.map((d) => pickFiverAnswer(list, d, 's'));
		expect(new Set(picked).size).toBe(list.length);
	});
});

describe('seal/unseal', () => {
	it('round-trips', () => {
		const s = sealWord('crane', '2026-12-17');
		expect(s).not.toContain('crane');
		expect(unsealWord(s, '2026-12-17')).toBe('crane');
	});
});

describe('replayFiver', () => {
	it('accepts a winning game and scores it', () => {
		const r = replayFiver(['slate', 'crane'], 'crane');
		expect(r).toEqual({ valid: true, solved: true, used: 2 });
		expect(fiverScore(r)).toBe(5);
	});

	it('rejects guesses after the win and malformed input', () => {
		expect(replayFiver(['crane', 'slate'], 'crane').valid).toBe(false);
		expect(replayFiver(['cr4ne'], 'crane').valid).toBe(false);
		expect(replayFiver(Array(7).fill('slate'), 'crane').valid).toBe(false);
	});

	it('scores a loss as zero', () => {
		expect(fiverScore(replayFiver(Array(6).fill('slate'), 'crane'))).toBe(0);
	});
});

it('builds share text without revealing letters', () => {
	const text = shareFiver(12, ['slate', 'crane'], 'crane');
	expect(text).toMatch(/^Puzzlebox Fiver #12 2\/6/);
	expect(text).not.toMatch(/crane|slate/);
	expect(shareFiver(12, ['react', 'crane'], 'crane').split('\n').slice(2)).toEqual(['▣▣■▣□', '■■■■■']);
	// No emoji anywhere: only the three plain geometric marks.
	expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
});

import { describe, expect, it } from 'vitest';
import { restFrom } from './rotation';
import dictionary from '../data/dictionary.json';
import familiar from '../data/wheel-words.json';
import pangrams from '../data/wheel-pangrams.json';
import { generateWheel, shareWheel, toWheelPublic, verifyWheel, wheelBonus, wheelHash, wheelKey, wheelPoints, wheelRank, wheelWordsFor } from './wordwheel';

const dict = [
	'plate', 'petal', 'leap', 'peal', 'pale', 'tape', 'late', 'tale', 'teal', 'plan', 'plant',
	'planet', 'pantile', 'lean', 'pane', 'neat', 'ante', 'pain', 'pint', 'tilapia', 'plait', 'lapin',
	'inlet', 'tile', 'lint', 'pine', 'pita', 'tail', 'nail', 'lain', 'pail', 'plaint', 'penal', 'panel',
	'paint', 'inapt', 'patine', 'pantie', 'paten', 'tine', 'tint', 'pelt', 'lept', 'clap', 'trap'
];

describe('wheelPoints', () => {
	it('scores by length with a pangram bonus', () => {
		expect(wheelPoints('leap')).toBe(1);
		expect(wheelPoints('plate')).toBe(2);
		expect(wheelPoints('pantile')).toBe(4 + 5);
	});
});

describe('wheelWordsFor', () => {
	it('requires the centre letter and only wheel letters', () => {
		const words = wheelWordsFor(dict, 'pantile', 'p');
		expect(words).toContain('plate');
		expect(words).not.toContain('tale'); // no centre letter
		expect(words).not.toContain('clap'); // "c" not on the wheel
	});
});

describe('generateWheel', () => {
	const opts = { words: dict, pangrams: ['pantile'], seed: 'x', minWords: 5, maxWords: 60 };

	it('is deterministic', () => {
		expect(generateWheel(opts)).toEqual(generateWheel(opts));
	});

	it('produces a playable public payload with hashed answers', () => {
		const sol = generateWheel(opts);
		const pub = toWheelPublic(sol, '2026-12-17');
		expect(pub.outer).toHaveLength(6);
		expect(pub.count).toBe(sol.words.length);
		expect(pub.hashes).toContain(wheelHash(sol.words[0], '2026-12-17'));
		expect(JSON.stringify(pub)).not.toContain(sol.words[0]);
	});

	it('throws when nothing fits', () => {
		expect(() => generateWheel({ ...opts, minWords: 1000 })).toThrow();
	});
});

describe('repeats', () => {
	it('uses every other set of letters before one comes back', () => {
		const used: [string, number][] = [];
		for (let day = 0; day < 120; day++) {
			const s = generateWheel({ words: familiar as string[], pangrams: pangrams as string[], seed: `r${day}`, rest: restFrom(used, day) });
			const key = wheelKey(s.words);
			expect(key).toBe([s.center, ...s.outer].sort().join(''));
			expect(used.some(([k]) => k === key)).toBe(false);
			used.push([key, day]);
		}
	});
	it('brings back the longest rested when all are used', () => {
		const opts = { words: dict, pangrams: ['pantile', 'planets'], minWords: 1, seed: 'x' };
		const days: Record<string, number> = { aeilnpt: 5, aelnpst: 90 };
		expect(wheelKey(generateWheel({ ...opts, words: [...dict, 'planets', 'pantile'], rest: (k) => days[k] }).words)).toBe('aelnpst');
	});
});

describe('verifyWheel', () => {
	it('drops invalid and duplicate words', () => {
		const r = verifyWheel(['plate', 'PLATE', 'zzzz'], ['plate', 'leap']);
		expect(r.words).toEqual(['plate']);
		expect(r.score).toBe(2);
		expect(r.complete).toBe(false);
	});
});

describe('bonus words', () => {
	const sol = { center: 'p', outer: [...'antile'], words: ['plate', 'leap'] };
	const bonus = wheelBonus(['plate', 'leap', 'pelt', 'late', 'clap'], sol);
	it('are real words on the wheel that are not answers', () => {
		expect(bonus).toEqual(['pelt']);
	});
	it('score without moving the count, the top score or completion', () => {
		const pub = toWheelPublic(sol, 's', bonus);
		expect(pub).toMatchObject({ count: 2, maxScore: 3, bonus: [wheelHash('pelt', 's')] });
		expect(verifyWheel(['pelt', 'plate'], sol.words, bonus)).toEqual({ words: ['pelt', 'plate'], score: 3, complete: false });
		expect(verifyWheel(['pelt', 'plate', 'leap'], sol.words, bonus).complete).toBe(true);
		expect(shareWheel(3, ['pelt', 'plate'], pub, 1)).toContain('1/2 words + 1 bonus');
	});
	it('cover every real word, so nothing in the dictionary is turned down', () => {
		for (const w of ['nope', 'tarp', 'yeah', 'heck']) expect(dictionary).toContain(w);
		for (let i = 0; i < 10; i++) {
			const s = generateWheel({ words: familiar as string[], pangrams: pangrams as string[], seed: `b${i}` });
			const all = [...s.words, ...wheelBonus(dictionary as string[], s)];
			expect(new Set(all).size).toBe(all.length);
			expect(all.sort()).toEqual(wheelWordsFor(dictionary as string[], s.center + s.outer.join(''), s.center).sort());
		}
	});
});

describe('wheelRank', () => {
	it('climbs with score', () => {
		expect(wheelRank(0, 100).name).toBe('Scribbler');
		expect(wheelRank(50, 100).name).toBe('Wordsmith');
		expect(wheelRank(100, 100).next).toBeNull();
	});
});

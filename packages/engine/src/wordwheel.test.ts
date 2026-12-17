import { describe, expect, it } from 'vitest';
import { generateWheel, toWheelPublic, verifyWheel, wheelHash, wheelPoints, wheelRank, wheelWordsFor } from './wordwheel';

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

describe('verifyWheel', () => {
	it('drops invalid and duplicate words', () => {
		const r = verifyWheel(['plate', 'PLATE', 'zzzz'], ['plate', 'leap']);
		expect(r.words).toEqual(['plate']);
		expect(r.score).toBe(2);
		expect(r.complete).toBe(false);
	});
});

describe('wheelRank', () => {
	it('climbs with score', () => {
		expect(wheelRank(0, 100).name).toBe('Seedling');
		expect(wheelRank(50, 100).name).toBe('Canopy');
		expect(wheelRank(100, 100).next).toBeNull();
	});
});

import { describe, expect, it } from 'vitest';
import { checkDraft, fillable, parseWeaveThemes, themeLine, themeProblem } from './weave-bank.mjs';

const words = 'bucket ladder sponge squeegee hose cloth bleach duster polish broom scraper brush'.split(' ');
const good = { title: 'Window cleaning', thread: "what's clean", clue: 'A bright and shiny job', words };
const rules = { dictionary: new Set([...words, 'what', 'clean', 'nasty', 'windows', 'spring']), blocked: new Set(['nasty']) };
const check = (change, others = []) => checkDraft({ ...good, ...change }, others, rules);

describe('checkDraft', () => {
	it('accepts a good theme and joins the thread', () => {
		expect(check({})).toEqual({ theme: { title: good.title, span: 'whatsclean', clue: good.clue, words, all: words }, dropped: [] });
	});
	it('drops single words that break the rules', () => {
		const { theme, dropped } = check({ words: [...words, 'nasty', 'zzzzz', 'wet rag', 'mop', 'clean', 'BROOM'] });
		expect(theme.words).toEqual(words);
		expect(dropped).toEqual(['nasty', 'zzzzz', 'wet rag', 'mop', 'clean']);
	});
	it.each([
		['a thread that is not real words', { thread: 'clean blorp' }, /blorp/],
		['a thread that is too long', { thread: 'spring clean windows' }, /6 to 14/],
		['a missing thread', { thread: undefined }, /thread/],
		['a clue with the thread in it', { clue: 'Squeaky clean' }, /thread/],
		['a clue with an answer in it', { clue: 'Grab a bucket' }, /bucket/],
		['a clue with a blocked word', { clue: 'A nasty job' }, /blocklist/],
		['a clue that would break the file', { clue: 'Wash | rinse' }, /clue/],
		['a clue with a line break', { clue: 'Wash\n## 1' }, /clue/],
		['a clue with a symbol', { clue: 'Wash it \u2728' }, /clue/],
		['a title with markup', { title: '<b>Window</b>' }, /title/],
		['too few words', { words: words.slice(0, 9) }, /only 9/],
		['words that are not a list', { words: 'bucket' }, /only 0/]
	])('rejects %s', (_, change, problem) => {
		expect(check(change).problem).toMatch(problem);
	});
	it('rejects themes too close to one already in use', () => {
		const other = { title: 'Other', span: 'otherthing', words: [] };
		expect(check({}, [other]).theme).toBeTruthy();
		expect(check({}, [{ ...other, title: 'window Cleaning' }]).problem).toMatch(/already a theme/);
		expect(check({}, [{ ...other, span: 'whatsclean' }]).problem).toMatch(/already uses/);
		expect(check({}, [{ ...other, words: words.slice(0, 6) }]).problem).toMatch(/half its words/);
	});
});

describe('weave-themes.txt', () => {
	it('reads back what add-weave writes', () => {
		const { theme } = check({});
		expect(parseWeaveThemes(`# note\n\n${themeLine(theme)}\r\n`, [], rules.blocked)).toEqual([theme]);
	});
	it('stops on a bad or repeated line', () => {
		const line = themeLine(check({}).theme);
		expect(() => parseWeaveThemes('Window cleaning: bucket, hose', [], rules.blocked)).toThrow(/can't read/);
		expect(() => parseWeaveThemes(`${line}\n${line}`, [], rules.blocked)).toThrow(/already a theme/);
	});
	it('knows when words cannot fill the grid', () => {
		expect(fillable(['aaaa', 'bbbb', 'cccc'], 'threads')).toBe(false);
		const even = 'abcdefghijkl'.split('').map((c) => c.repeat(4));
		expect(themeProblem({ title: 'Even', span: 'threads', clue: 'Odd one out', words: even }, [], new Set())).toMatch(/fills the grid/);
	});
});

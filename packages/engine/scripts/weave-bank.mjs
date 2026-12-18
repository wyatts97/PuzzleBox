// Reads and checks Weave themes. The data build uses it on bank/weave-themes.txt, and
// add-weave.mjs uses it on new suggestions, so both follow the same rules.

/** Letters in a Weave grid. */
const WEAVE_CELLS = 48;
const MIN_WORDS = 10;
const MAX_CLUE = 60;
/** Words of one or two letters that can be part of a thread ("on the road"). */
const SHORT = new Set('a i an as at be by do go he in is it me my no of on or so to up us we'.split(' '));

const TITLE = /^[A-Z][A-Za-z0-9' &,-]{2,39}$/;
const CLUE = /^[A-Za-z0-9][A-Za-z0-9 ,.!?'&-]*$/;
const WORD = /^[a-z]{4,10}$/;

/** Can some 4 to 9 of these words fill the rest of the grid exactly? */
export function fillable(words, span) {
	const target = WEAVE_CELLS - span.length;
	let reach = new Set(['0:0']);
	for (const w of words) {
		const next = new Set(reach);
		for (const r of reach) {
			const [n, sum] = r.split(':').map(Number);
			if (n < 9 && sum + w.length <= target) next.add(`${n + 1}:${sum + w.length}`);
		}
		reach = next;
	}
	return [4, 5, 6, 7, 8, 9].some((n) => reach.has(`${n}:${target}`));
}

/** What's wrong with a theme, or null. `others` are the themes already in use. */
export function themeProblem({ title, span, clue, words }, others, blocked) {
	if (!TITLE.test(title)) return 'the title has odd characters or the wrong length';
	if (!/^[a-z]{6,14}$/.test(span)) return 'the thread must be 6 to 14 letters';
	if (clue.length > MAX_CLUE || !CLUE.test(clue)) return `the clue has odd characters or is over ${MAX_CLUE} long`;
	const bad = words.find((w) => !WORD.test(w));
	if (bad) return `"${bad}" isn't a single word of 4 to 10 letters`;
	if (new Set(words).size !== words.length) return 'a word is listed twice';
	if (words.length < MIN_WORDS) return `only ${words.length} usable words, ${MIN_WORDS} needed`;
	const text = `${title} ${clue}`.toLowerCase().match(/[a-z]+/g);
	const rude = [span, ...words, ...text].find((w) => blocked.has(w));
	if (rude) return `"${rude}" is on the blocklist`;
	const shown = clue.toLowerCase().match(/[a-z]+/g) ?? [];
	const given = words.find((w) => shown.includes(w));
	if (given) return `the clue gives away "${given}"`;
	for (const o of others) {
		if (o.title.toLowerCase() === title.toLowerCase()) return `there's already a theme called "${o.title}"`;
		if (o.span === span) return `"${o.title}" already uses that thread`;
		const shared = words.filter((w) => o.words.includes(w)).length;
		if (shared * 2 >= words.length) return `half its words are in "${o.title}"`;
	}
	if (!fillable(words, span)) return "no mix of its words fills the grid";
	return null;
}

/** Reads bank/weave-themes.txt. Throws on the first bad line. */
export function parseWeaveThemes(text, others, blocked) {
	const themes = [];
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim();
		if (!line || line.startsWith('#')) continue;
		const m = /^([^:|]+):([^|]+)\|([^|]+)\|([^|]+)$/.exec(line);
		if (!m) throw new Error(`weave-themes.txt: can't read "${line}"`);
		const [title, list, span, clue] = m.slice(1).map((s) => s.trim());
		const words = list.split(',').map((s) => s.trim().toLowerCase());
		const theme = { title, span: span.toLowerCase(), clue, words };
		const problem = themeProblem(theme, [...others, ...themes], blocked);
		if (problem) throw new Error(`weave-themes.txt: "${title}": ${problem}`);
		themes.push({ ...theme, all: words });
	}
	return themes;
}

export const themeLine = (t) => `${t.title}: ${t.words.join(', ')} | ${t.span.toUpperCase()} | ${t.clue}`;

/**
 * Turns one suggestion into a theme, dropping single words that don't pass, or says why it can't be used.
 * The thread arrives as a phrase ("fruit bowl"), so each of its words can be looked up.
 */
export function checkDraft(draft, others, { dictionary, blocked }) {
	const text = (s) => String(s ?? '').trim().replace(/[‘’]/g, "'").replace(/\s+/g, ' ');
	const parts = text(draft.thread).toLowerCase().replace(/'/g, '').split(/[ -]+/);
	const isWord = (w) => dictionary.has(w) || SHORT.has(w);
	// "what's" is looked up as "what".
	const unknown = parts.find((p) => !isWord(p) && !(p.endsWith('s') && isWord(p.slice(0, -1))));
	if (unknown !== undefined) return { problem: `"${unknown}" in the thread isn't in the dictionary` };
	const span = parts.join('');
	const all = [...new Set((Array.isArray(draft.words) ? draft.words : []).map((w) => text(w).toLowerCase()))];
	const words = all.filter((w) => WORD.test(w) && dictionary.has(w) && !blocked.has(w) && !span.includes(w));
	const dropped = all.filter((w) => !words.includes(w));
	const theme = { title: text(draft.title), span, clue: text(draft.clue), words };
	if (parts.some((p) => p.length >= 4 && theme.clue.toLowerCase().includes(p))) return { problem: 'the clue gives away the thread' };
	const problem = themeProblem(theme, others, blocked);
	return problem ? { problem, dropped } : { theme: { ...theme, all: words }, dropped };
}

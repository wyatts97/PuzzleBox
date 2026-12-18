// Builds the data Clusters and Weave are generated from:
//
// 1. Reads the hand-written category bank (bank/categories.txt).
// 2. Mines wordplay categories from the word lists: "___ ball", hidden words,
//    palindromes, silent letters and so on. These use exact rules.
// 3. For every word any category can use, works out every category it could fit, not
//    just the one it was listed under. Hand-written categories are widened with Open
//    English WordNet (CC BY 4.0): if most members of "Cheeses" sit under "cheese" in
//    WordNet, every other cheese counts as fitting too. The puzzle generator uses this
//    to prove a puzzle has one answer.
//
// Output: data/clusters.json and data/weave-themes.json (generated, not committed).
import wordlist from 'wordlist-english';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { fetchCached, SOURCES } from './build-crossword.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'data');

/** Most members a mined category keeps (the most common ones). */
const MINED_MAX = 16;
const MINED_MIN = 5;
/** A WordNet group only widens a category if it covers this share of the members... */
const ANCHOR_SHARE = 0.5;
/** ...and isn't too general ("object", "person"). */
const ANCHOR_MAX = 300;
const WEAVE_CELLS = 48;

const read = (p) => readFileSync(p, 'utf8');
const letters = (w) => w.replace(/[^a-z]/g, '');

// ---- word lists ----

const blocklist = new Set(read(join(here, 'blocklist.txt')).split(/\r?\n/).map((s) => s.trim().toLowerCase()).filter((s) => s && !s.startsWith('#')));
/** word -> SCOWL tier (10 = most common), US spelling. */
const tierOf = new Map();
for (const t of [10, 20, 35, 40, 50]) {
	for (const d of ['english', 'english/american']) {
		for (const w of wordlist[`${d}/${t}`] ?? []) if (/^[a-z]+$/.test(w) && !blocklist.has(w) && !tierOf.has(w)) tierOf.set(w, t);
	}
}
const known = (w, max = 35) => (tierOf.get(w) ?? 99) <= max;

// ---- hand-written bank ----

function parseBank(text) {
	const cats = [];
	const notCompound = new Set();
	const skip = new Set();
	const also = [];
	let tier = 0;
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim();
		if (!line || (line.startsWith('#') && !line.startsWith('##'))) continue;
		const head = /^##\s*([1-4])$/.exec(line);
		if (head) {
			tier = Number(head[1]);
			continue;
		}
		if (line.startsWith('!not-compound:')) {
			for (const w of line.slice(14).split(',')) notCompound.add(w.trim());
			continue;
		}
		if (line.startsWith('!skip:')) {
			for (const w of line.slice(6).split(',')) skip.add(w.trim());
			continue;
		}
		if (line.startsWith('!also ')) {
			const at = line.indexOf(':');
			also.push([line.slice(6, at).trim(), line.slice(at + 1).split(',').map((s) => s.trim()).filter(Boolean)]);
			continue;
		}
		const [body, span, clue] = line.split('|').map((s) => s.trim());
		const colon = body.indexOf(':');
		if (colon < 1 || !tier) throw new Error(`bad bank line: ${line}`);
		const title = body.slice(0, colon).trim();
		const members = [...new Set(body.slice(colon + 1).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))];
		for (const m of members) if (!/^[a-z][a-z' -]*$/.test(m)) throw new Error(`"${title}": bad member "${m}"`);
		if (members.length < 4) throw new Error(`"${title}" needs at least 4 members`);
		const cat = { title, tier, members, fits: new Set(members.map(letters)) };
		const typesOf = /^Types of ([a-z]+)$/.exec(title);
		if (typesOf) {
			cat.title = `___ ${typesOf[1]}`;
			cat.suffix = typesOf[1];
			cat.tier = 4; // fill in the blank is wordplay
		}
		if (span) {
			const s = letters(span.toLowerCase());
			if (s.length < 6 || s.length > 14 || !clue) throw new Error(`"${title}": bad Weave part`);
			cat.weave = { span: s, clue };
		}
		cats.push(cat);
	}
	return { cats, notCompound, skip, also };
}

const bank = parseBank(read(join(here, '..', 'bank', 'categories.txt')));
const cats = bank.cats;

// ---- mined wordplay ----

/** Splits into two joined words ("foot" + "ball"), as judged by the word lists. */
const compound = (a, b) => a.length >= 3 && b.length >= 3 && known(a) && known(b) && known(a + b) && !bank.notCompound.has(a + b);
const allWords = [...tierOf.keys()].filter((w) => known(w));
const byCommon = (a, b) => tierOf.get(a) - tierOf.get(b) || a.length - b.length || (a < b ? -1 : 1);

const SUFFIXES = 'ball fly board house light work fish bird room book time line wood stone fire water bell cake bow boat berry nut side way ware pot land shop horse paper port step storm mark print yard wall hole man head hand shake back stick bag cup box town proof burn craft'.split(' ');
const PREFIXES = 'fire sun sea snow rain star moon water sand back foot hand head eye book door air butter pan cup home mail honey tooth hair horse dog cat bird earth house life play rail road shoe show side stair pass key gold silver wind wood work over under out news birth blue black green white cross day night half heart jelly lady main mid pin rock ship skate soft space tea time top under up wall water web wheel'.split(' ');

const handSuffixes = new Set(cats.filter((c) => c.suffix).map((c) => c.suffix));
const mined = [];

/** "cats", "played", "baking": forms of a word that is in the list itself. Never picked, still checked. */
function inflected(w) {
	const base = (s) => s.length >= 2 && known(s, 50);
	const undouble = (s) => (/(.)\1$/.test(s) ? s.slice(0, -1) : '');
	if (/[^s]s$/.test(w) && (base(w.slice(0, -1)) || (w.endsWith('es') && base(w.slice(0, -2))) || (w.endsWith('ies') && base(w.slice(0, -3) + 'y')))) return true;
	for (const end of ['ed', 'ing', 'er', 'est']) {
		if (!w.endsWith(end)) continue;
		const s = w.slice(0, -end.length);
		if (base(s) || base(s + 'e') || base(undouble(s)) || (s.endsWith('i') && base(s.slice(0, -1) + 'y'))) return true;
	}
	return w.endsWith('men') && base(w.slice(0, -2) + 'an');
}

/** rule(word) decides membership; pool is where members are picked from. */
function mine(title, tier, rule, pool = allWords) {
	const members = pool.filter((w) => w.length >= 3 && known(w, 35) && !bank.skip.has(w) && !inflected(w) && rule(w)).sort(byCommon).slice(0, MINED_MAX);
	if (members.length < MINED_MIN) return;
	mined.push({ title, tier, members, rule });
}

for (const s of new Set(SUFFIXES)) {
	if (handSuffixes.has(s)) continue;
	mine(`___ ${s}`, 4, (w) => compound(w, s));
}
for (const p of new Set(PREFIXES)) mine(`${p[0].toUpperCase()}${p.slice(1)} ___`, 4, (w) => compound(p, w));

// Hidden words: the target sits inside, without being a real part of the word (no "cats", no "catfish").
const ENDINGS = ['', 's', 'es', 'd', 'ed', 'er', 'ers', 'ing', 'ings', 'y', 'ly', 'ish', 'less', 'ful', 'en', 'al', 'n', 'ness'];
const hides = (targets) => (w) =>
	targets.some((t) => {
		const i = w.indexOf(t);
		if (i < 0 || w === t) return false;
		const before = w.slice(0, i);
		const after = w.slice(i + t.length);
		if (!before && ENDINGS.includes(after)) return false;
		if ((!before || known(before, 50)) && (!after || known(after, 50)) && before.length + after.length >= 3) return false;
		return true;
	});
const HIDDEN = {
	'Hidden animals': 'bear deer lion wolf mole seal crow hare goat lamb mule toad frog wasp moth slug newt swan duck boar mink puma ibis crab clam lynx hawk kiwi finch otter tiger horse camel',
	'Hidden body parts': 'chin shin knee hand head heel palm nail hair skin brow lips nose neck foot lung vein toes hips ears scalp spine',
	'Hidden numbers': 'one two six ten nine eight seven four five three',
	'Hidden colors': 'red tan pink blue gold gray lime rust teal navy green brown',
	'Hidden metals': 'tin iron lead gold zinc steel brass copper silver',
	'Hidden trees': 'oak elm fir ash pine yew teak lime cedar birch beech',
	'Hidden money': 'cent penny pound dollar euro franc rand lira yen peso dinar real',
	'Hidden planets': 'mars earth venus pluto saturn'
};
for (const [title, targets] of Object.entries(HIDDEN)) mine(title, 4, hides(targets.split(' ')), allWords.filter((w) => w.length >= 5));

const reversed = (w) => [...w].reverse().join('');
mine('Palindromes', 4, (w) => w.length >= 3 && w === reversed(w), allWords.filter((w) => w.length >= 4));
mine('Spell another word backwards', 4, (w) => w.length >= 3 && reversed(w) !== w && known(reversed(w)), allWords.filter((w) => w.length >= 4));
mine('Silent first letter', 4, (w) => /^(kn|wr|gn|ps|pn)/.test(w) || /^(hour|honest|honou?r|heir)/.test(w));
mine('End in a silent letter B or N', 4, (w) => /(mb|mn)$/.test(w));
mine('No A, E, I, O or U', 4, (w) => w.length >= 3 && !/[aeiou]/.test(w), allWords.filter((w) => w.length >= 4));

// Anagram families: "stop, pots, tops, spot, post, opts".
const MAX_FAMILIES = 8;
const families = new Map();
for (const w of allWords) if (w.length >= 4) families.set([...w].sort().join(''), [...(families.get([...w].sort().join('')) ?? []), w]);
let familyCount = 0;
for (const [key, list] of families) {
	const common = list.filter((w) => known(w, 20));
	if (common.length < 4 && !(common.length === 3 && list.length >= 5)) continue;
	if (++familyCount > MAX_FAMILIES) break;
	mined.push({ title: 'Anagrams of each other', tier: 4, members: list.sort(byCommon).slice(0, Math.max(4, common.length)), rule: (w) => [...w].sort().join('') === key, key });
}

// ---- WordNet ----

function parseNouns(xml) {
	const up = new Map(); // synset -> hypernyms
	for (const m of xml.matchAll(/<Synset id="([^"]+)"([^>]*)>([\s\S]*?)<\/Synset>/g)) {
		const ups = [...m[3].matchAll(/<SynsetRelation relType="(?:instance_)?hypernym" target="([^"]+)"/g)].map((r) => r[1]);
		if (ups.length) up.set(m[1], ups);
	}
	const senses = new Map(); // letters-only lemma -> noun synsets
	const verbs = new Set(); // lemmas with a verb sense
	const lemmas = new Map(); // synset -> single-word lemmas
	for (const m of xml.matchAll(/<LexicalEntry [^>]*>([\s\S]*?)<\/LexicalEntry>/g)) {
		const lemma = /<Lemma writtenForm="([^"]*)" partOfSpeech="([^"]*)"/.exec(m[1]);
		if (!lemma) continue;
		const key = letters(lemma[1].toLowerCase());
		if (!key) continue;
		if (lemma[2] === 'v') verbs.add(key);
		if (lemma[2] !== 'n') continue;
		const ids = [...m[1].matchAll(/<Sense [^>]*synset="([^"]+)"/g)].map((s) => s[1]);
		senses.set(key, [...(senses.get(key) ?? []), ...ids]);
		for (const id of ids) lemmas.set(id, [...(lemmas.get(id) ?? []), key]);
	}
	const down = new Map();
	for (const [child, ups] of up) for (const u of ups) down.set(u, [...(down.get(u) ?? []), child]);
	return { up, down, senses, lemmas, verbs };
}

const wn = parseNouns(gunzipSync(await fetchCached(SOURCES.wordnet)).toString('utf8'));

const ancestorCache = new Map();
function ancestors(synset) {
	const cached = ancestorCache.get(synset);
	if (cached) return cached;
	const out = new Set();
	const todo = [synset];
	while (todo.length) for (const u of wn.up.get(todo.pop()) ?? []) if (!out.has(u)) out.add(u), todo.push(u);
	ancestorCache.set(synset, out);
	return out;
}
const wordAncestors = (w) => new Set((wn.senses.get(w) ?? []).flatMap((s) => [...ancestors(s)]));

const closureCache = new Map();
/** Every lemma under a synset, or null if there are more than ANCHOR_MAX. */
function closure(synset) {
	if (closureCache.has(synset)) return closureCache.get(synset);
	const seen = new Set([synset]);
	const out = new Set();
	const todo = [synset];
	let result = out;
	while (todo.length) {
		const s = todo.pop();
		for (const l of wn.lemmas.get(s) ?? []) out.add(l);
		if (out.size > ANCHOR_MAX * 4) {
			result = null;
			break;
		}
		for (const c of wn.down.get(s) ?? []) if (!seen.has(c)) seen.add(c), todo.push(c);
	}
	closureCache.set(synset, result);
	return result;
}

/** Widens a hand-written category with everything WordNet files beside most of its members. */
function widen(cat) {
	const words = cat.members.map(letters);
	const count = new Map();
	for (const w of words) for (const a of wordAncestors(w)) count.set(a, (count.get(a) ?? 0) + 1);
	const need = Math.max(3, Math.ceil(words.length * ANCHOR_SHARE));
	let best = null;
	for (const [synset, n] of count) {
		if (n < need) continue;
		const under = closure(synset);
		if (!under) continue;
		const common = [...under].filter((w) => known(w, 50));
		if (common.length <= ANCHOR_MAX && (!best || common.length < best.length)) best = common;
	}
	if (best) for (const w of best) cat.fits.add(w);
	return best?.length ?? 0;
}

const isA = (w, names) => {
	const roots = names.flatMap((n) => wn.senses.get(n)?.slice(0, 1) ?? []);
	const a = wordAncestors(w);
	return roots.some((r) => a.has(r));
};
const pick = (re) => cats.filter((c) => re.test(c.title)).flatMap((c) => c.members.map(letters));
const ANIMALS = new Set([...pick(/^(Birds|Farm animals|Pets|Big cats|Fish$|Insects|Sea creatures|Reptiles|Snakes|Baby animals|Male animals|Female animals|Dog breeds)/), ...'ape badger bear beaver bat camel deer fox frog hare hound leech monkey otter rat skunk snail squirrel weasel wolf worm zebra'.split(' ')]);
const BODY = new Set(pick(/^(Body parts|Parts of the face)/));
mine('Animals that are also verbs', 4, (w) => wn.verbs.has(w) && (ANIMALS.has(w) || isA(w, ['animal'])),
	// Picked from everyday verbs only; the rule still counts rarer ones.
	'ape badger bat bear buck bug crane crow dog duck ferret fish fly hawk hog hound kid parrot perch ram seal squirrel swallow weasel wolf worm'.split(' '));
mine('Body parts that are also verbs', 3, (w) => wn.verbs.has(w) && BODY.has(w), [...BODY]);

// ---- things that fit without being listed ----

for (const [title, words] of bank.also) {
	const cat = cats.find((c) => c.title === title);
	if (!cat) throw new Error(`!also: no category called "${title}"`);
	for (const w of words) {
		const from = w.startsWith('@') ? [...cats, ...mined].filter((c) => c.title === w.slice(1)) : null;
		if (from && !from.length) throw new Error(`!also ${title}: no category called "${w.slice(1)}"`);
		for (const m of from ? from.flatMap((c) => c.members) : [w]) cat.fits.add(letters(m));
	}
}

// ---- every category each usable word could fit ----

let widened = 0;
for (const c of cats) if (widen(c)) widened++;
for (const c of cats) if (c.suffix) c.rule = (w) => compound(w, c.suffix);

const seenTitles = new Set();
const all = [...cats, ...mined].filter((c) => {
	const key = c.title + (c.key ?? '');
	if (seenTitles.has(key)) return false;
	seenTitles.add(key);
	return true;
});
const union = [...new Set(all.flatMap((c) => c.members))].sort();
const fits = {};
for (const w of union) {
	const bare = letters(w);
	fits[w] = all.flatMap((c, i) => (c.members.includes(w) || c.fits?.has(bare) || c.rule?.(bare) ? [i] : []));
}

// ---- Weave themes ----

/** Can some 4 to 9 of these words fill the rest of the grid exactly? */
function fillable(words, span) {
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

const themes = [];
for (const c of cats) {
	if (!c.weave) continue;
	const words = c.members.filter((m) => /^[a-z]{4,10}$/.test(m) && m !== c.weave.span);
	if (!fillable(words, c.weave.span)) {
		console.warn(`weave: "${c.title}" can't fill the grid, skipped`);
		continue;
	}
	themes.push({ title: c.title, span: c.weave.span, clue: c.weave.clue, words, all: c.members.map(letters) });
}

// ---- output ----

mkdirSync(outDir, { recursive: true });
writeFileSync(
	join(outDir, 'clusters.json'),
	JSON.stringify({ cats: all.map((c) => ({ title: c.title, tier: c.tier, words: c.members })), fits })
);
writeFileSync(join(outDir, 'weave-themes.json'), JSON.stringify(themes));
const perTier = [1, 2, 3, 4].map((t) => `${t}:${all.filter((c) => c.tier === t).length}`).join(' ');
console.log(`${'clusters'.padEnd(16)} ${String(all.length).padStart(6)} categories (${perTier}), ${union.length} words, ${widened} widened`);
console.log(`${'weave-themes'.padEnd(16)} ${String(themes.length).padStart(6)} themes`);

if (process.argv.includes('--list')) for (const c of mined) console.log(`[${c.tier}] ${c.title}: ${c.members.join(', ')}`);

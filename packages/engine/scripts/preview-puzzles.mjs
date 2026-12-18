// Prints upcoming-style Clusters and Weave puzzles, to judge changes to the category bank.
//   npm run preview -- clusters 10
//   npm run preview -- weave 5 some-other-seed
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const { module } = await runnerImport(fileURLToPath(new URL('../src/index.ts', import.meta.url)));
const { buildTrie, countSplits, generateClusters, generateWeave, restFrom, weaveKey, weaveWords } = module;

const [game = 'clusters', count = '5', secret = 'preview'] = process.argv.slice(2);
const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const times = [];
/** What earlier days used, as the server would look up. */
const used = [];
const timed = (make) => {
	const t = performance.now();
	const out = make();
	times.push(performance.now() - t);
	return out;
};

if (game === 'clusters') {
	const bank = data('clusters');
	for (let day = 0; day < Number(count); day++) {
		const p = timed(() => generateClusters({ bank, secret, day, rest: restFrom(used, day) }));
		for (const g of p.groups) used.push([g.title, day]);
		const ids = p.groups.map((g) => bank.cats.findIndex((c) => c.title === g.title && g.words.every((w) => c.words.includes(w))));
		console.log(`\n#${day}  splits: ${countSplits(p.words, bank.fits)}`);
		for (const g of p.groups) {
			// "*" marks a word that could also pass for another group here.
			const words = g.words.map((w) => w + (ids.filter((i) => bank.fits[w].includes(i)).length > 1 ? '*' : ''));
			console.log(`  ${g.tier} ${g.title}: ${words.join(', ')}`);
		}
	}
} else {
	const themes = data('weave-themes');
	const trie = buildTrie(weaveWords(data('dictionary')));
	for (let day = 0; day < Number(count); day++) {
		const p = timed(() => generateWeave({ themes, trie, secret, day, rest: restFrom(used, day) }));
		used.push([weaveKey(p), day]);
		console.log(`\n#${day}  ${p.title} — “${p.clue}”  (${p.extras.length} ordinary words)`);
		console.log(`  ${p.words[0].toUpperCase()} + ${p.words.slice(1).join(', ')}`);
		for (let r = 0; r < 8; r++) console.log('  ' + [...p.letters.slice(r * 6, r * 6 + 6)].map((ch, c) => (p.paths[0].includes(r * 6 + c) ? ch.toUpperCase() : ch)).join(' '));
	}
}
times.sort((a, b) => a - b);
console.log(`\n${times.length} puzzles, median ${times[times.length >> 1].toFixed(0)}ms, slowest ${times.at(-1).toFixed(0)}ms`);

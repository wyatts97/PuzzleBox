/**
 * How each game makes a day's puzzle: a public payload and a private solution. This needs the word lists
 * and can take seconds, so it runs in its own thread: import generator.ts, never this file, from the app.
 */
import fiverAnswers from '@puzzlebox/engine/data/fiver-answers.json';
import wheelPangrams from '@puzzlebox/engine/data/wheel-pangrams.json';
import wheelWords from '@puzzlebox/engine/data/wheel-words.json';
import sidesSeeds from '@puzzlebox/engine/data/sides-seeds.json';
import sidesWords from '@puzzlebox/engine/data/sides-words.json';
import pocketWords from '@puzzlebox/engine/data/pocket-words.json';
import clusterBank from '@puzzlebox/engine/data/clusters.json';
import weaveThemes from '@puzzlebox/engine/data/weave-themes.json';
import dictionary from '@puzzlebox/engine/data/dictionary.json';
import {
	buildTrie,
	dayNumber,
	fillPocket,
	generateClusters,
	generateSides,
	generateSpots,
	generateSudoku,
	generateWeave,
	generateWheel,
	pickFiverAnswer,
	refreshPocketClues,
	refreshWeave,
	sealWord,
	SPOTS_LEVELS,
	SUDOKU_LEVELS,
	toPocketPublic,
	toSidesPublic,
	toSudokuPublic,
	toWeavePublic,
	toWheelPublic,
	weaveWords,
	wheelBonus,
	wheelHash,
	widenSides,
	type ClusterBank,
	type PocketEntry,
	type Rest,
	type SidesSolution,
	type WeaveTheme
} from '@puzzlebox/engine';

export interface Built {
	public: Record<string, unknown>;
	solution: Record<string, unknown>;
}

export interface Builder {
	/** `rest` says how long ago each of the things the game's `uses` names was last used. */
	build(date: string, secret: string, rest: Rest): Built;
	/** Brings a stored puzzle's accepted words or clues up to date. The puzzle itself must not change, nor may words be dropped. */
	refresh?(stored: { public: any; solution: any }, date: string): Built;
}

/** Slow to make, and only Weave needs it. */
let trie: ReturnType<typeof buildTrie> | undefined;
const weaveTrie = () => (trie ??= buildTrie(weaveWords(dictionary)));

export const BUILDERS: Record<string, Builder> = {
	fiver: {
		build(date, secret, rest) {
			const answer = pickFiverAnswer(fiverAnswers, secret, rest);
			return { public: { sealed: sealWord(answer, date) }, solution: { answer } };
		}
	},

	wordwheel: {
		build(date, secret, rest) {
			const sol = generateWheel({ words: wheelWords, pangrams: wheelPangrams, seed: `${secret}:${date}`, rest });
			const bonus = wheelBonus(dictionary, sol);
			return { public: { ...toWheelPublic(sol, date, bonus) }, solution: { words: sol.words, bonus } };
		},
		refresh({ public: pub, solution }, date) {
			const bonus = wheelBonus(dictionary, { center: pub.center, outer: pub.outer, words: solution.words });
			return { public: { ...pub, bonus: bonus.map((w) => wheelHash(w, date)).sort() }, solution: { ...solution, bonus } };
		}
	},

	foursides: {
		build(date, secret, rest) {
			const sol = widenSides(generateSides({ words: sidesWords, seeds: sidesSeeds, seed: `${secret}:${date}`, rest }), dictionary);
			return {
				// The two-word solution is sealed (obfuscated, like Fiver's answer) so it can be shown after solving.
				public: { ...toSidesPublic(sol, date), sealed: sealWord(sol.pair.join(' '), date) },
				solution: { sides: sol.sides, words: sol.words, pair: sol.pair }
			};
		},
		refresh({ public: pub, solution }, date) {
			const sol = widenSides(solution as SidesSolution, dictionary);
			return { public: { ...pub, ...toSidesPublic(sol, date) }, solution: { ...sol } };
		}
	},

	pocket: {
		build(date, secret, rest) {
			const sol = fillPocket({ entries: pocketWords as unknown as PocketEntry[], seed: `${secret}:${date}`, rest });
			return { public: { ...toPocketPublic(sol, (s) => sealWord(s, date)) }, solution: { grid: sol.grid } };
		},
		refresh({ public: pub, solution }) {
			return { public: { ...pub, clues: refreshPocketClues(pub.clues, solution.grid, pocketWords as unknown as PocketEntry[]) }, solution };
		}
	},

	clusters: {
		build(date, secret, rest) {
			const p = generateClusters({ bank: clusterBank as unknown as ClusterBank, secret, day: dayNumber(date), rest });
			return { public: { words: p.words, sealed: sealWord(JSON.stringify(p.groups), date) }, solution: { groups: p.groups } };
		}
	},

	weave: {
		build(date, secret, rest) {
			const p = generateWeave({ themes: weaveThemes as WeaveTheme[], trie: weaveTrie(), secret, day: dayNumber(date), rest });
			return { public: { ...toWeavePublic(p, date, (s) => sealWord(s, date)) }, solution: { words: p.words, paths: p.paths } };
		},
		refresh({ public: pub, solution }, date) {
			return { public: refreshWeave(pub, solution.words, date, weaveTrie()), solution };
		}
	},

	...Object.fromEntries(
		SPOTS_LEVELS.map((level): [string, Builder] => [
			`spots-${level}`,
			{
				build(date, secret) {
					const p = generateSpots({ seed: `${secret}:${date}`, level });
					return { public: { ...p.public }, solution: { board: p.public, placements: p.solution.placements } };
				}
			}
		])
	),
	...Object.fromEntries(
		SUDOKU_LEVELS.map((level): [string, Builder] => [
			`sudoku-${level}`,
			{
				build(date, secret) {
					const p = generateSudoku(`${secret}:${date}`, level);
					return { public: { ...toSudokuPublic(p, (s) => sealWord(s, date)) }, solution: { grid: p.solution, tier: p.tier } };
				}
			}
		])
	)
};

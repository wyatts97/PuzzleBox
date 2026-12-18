/**
 * Server-side game registry. Each game knows how to build a day's puzzle
 * (public payload + private solution) and how to verify a submitted result.
 * To add a game: write its rules in packages/engine, then register it here
 * and in src/lib/games.ts.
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
	fillPocket,
	fiverScore,
	pocketScore,
	pocketUses,
	refreshPocketClues,
	toPocketPublic,
	verifyPocket,
	type PocketEntry,
	generateSides,
	generateWheel,
	pickFiverAnswer,
	replayFiver,
	sealWord,
	sidesScore,
	sidesUses,
	type SidesSolution,
	toSidesPublic,
	toWheelPublic,
	verifySides,
	verifyWheel,
	wheelBonus,
	wheelHash,
	wheelKey,
	widenSides,
	generateSudoku,
	SUDOKU_LEVELS,
	toSudokuPublic,
	verifySudoku,
	type SudokuLevel,
	generateSpots,
	SPOTS_LEVELS,
	verifySpots,
	type SpotsLevel,
	clustersScore,
	generateClusters,
	replayClusters,
	type ClusterBank,
	buildTrie,
	dayNumber,
	generateWeave,
	refreshWeave,
	toWeavePublic,
	verifyWeave,
	weaveKey,
	weaveScore,
	weaveWords,
	type Rest,
	type WeaveTheme
} from '@puzzlebox/engine';

export interface Verified {
	score: number;
	solved: boolean;
	detail: Record<string, unknown>;
}

export interface Built {
	public: Record<string, unknown>;
	solution: Record<string, unknown>;
}

export interface ServerGame {
	/** `rest` says how long ago each of the things `uses` names was last used. */
	build(date: string, secret: string, rest: Rest): Built;
	/** For games dealt from a list: what a stored puzzle took from it, so it isn't picked again too soon. */
	uses?(solution: any): string[];
	/** Brings a stored puzzle's accepted words or clues up to date. The puzzle itself must not change, nor may words be dropped. */
	refresh?(stored: { public: any; solution: any }, date: string): Built;
	/** Throws on an impossible submission. */
	verify(solution: any, detail: any): Verified;
	/** Whether a later submission may replace an earlier one (true for games played in many sittings). */
	updatable: boolean;
}

const asStrings = (v: unknown): string[] => (Array.isArray(v) ? v.map((s) => String(s).toLowerCase()).slice(0, 500) : []);

/** Built on first use: only the server that generates puzzles needs it. */
let weaveTrie: ReturnType<typeof buildTrie> | undefined;

export const SERVER_GAMES: Record<string, ServerGame> = {
	fiver: {
		updatable: false,
		uses: (solution) => [solution.answer],
		build(date, secret, rest) {
			const answer = pickFiverAnswer(fiverAnswers, secret, rest);
			return { public: { sealed: sealWord(answer, date) }, solution: { answer } };
		},
		verify(solution, detail) {
			const guesses = asStrings(detail?.guesses);
			const r = replayFiver(guesses, solution.answer);
			if (!r.valid) throw new Error('impossible game');
			return { score: fiverScore(r), solved: r.solved, detail: { guesses } };
		}
	},

	wordwheel: {
		updatable: true,
		uses: (solution) => [wheelKey(solution.words)],
		build(date, secret, rest) {
			const sol = generateWheel({ words: wheelWords, pangrams: wheelPangrams, seed: `${secret}:${date}`, rest });
			const bonus = wheelBonus(dictionary, sol);
			return { public: { ...toWheelPublic(sol, date, bonus) }, solution: { words: sol.words, bonus } };
		},
		refresh({ public: pub, solution }, date) {
			const bonus = wheelBonus(dictionary, { center: pub.center, outer: pub.outer, words: solution.words });
			return { public: { ...pub, bonus: bonus.map((w) => wheelHash(w, date)).sort() }, solution: { ...solution, bonus } };
		},
		verify(solution, detail) {
			const r = verifyWheel(asStrings(detail?.found), solution.words, solution.bonus);
			return { score: r.score, solved: r.complete, detail: { found: r.words } };
		}
	},

	foursides: {
		// Submitted once, when solved; players can undo words freely before that.
		updatable: false,
		uses: (solution) => sidesUses(solution),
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
		},
		verify(solution, detail) {
			const words = asStrings(detail?.words);
			const r = verifySides(words, solution);
			if (!r.valid) throw new Error('impossible game');
			return { score: r.solved ? sidesScore(words.length) : 0, solved: r.solved, detail: { words } };
		}
	},

	pocket: {
		// Submitted once, when solved. The time is the player's own (it can't be checked);
		// any use of check, reveal or autocheck ranks the solve after every clean one.
		updatable: false,
		uses: (solution) => pocketUses(solution.grid),
		build(date, secret, rest) {
			const sol = fillPocket({ entries: pocketWords as unknown as PocketEntry[], seed: `${secret}:${date}`, rest });
			return { public: { ...toPocketPublic(sol, (s) => sealWord(s, date)) }, solution: { grid: sol.grid } };
		},
		refresh({ public: pub, solution }) {
			return { public: { ...pub, clues: refreshPocketClues(pub.clues, solution.grid, pocketWords as unknown as PocketEntry[]) }, solution };
		},
		verify(solution, detail) {
			const grid = typeof detail?.grid === 'string' ? detail.grid.slice(0, 25) : '';
			if (!verifyPocket(grid, solution.grid).solved) throw new Error('wrong grid');
			const seconds = Math.max(1, Math.min(86_400, Math.round(Number(detail?.seconds) || 0)));
			const helped = detail?.helped === true;
			return { score: pocketScore(seconds, helped), solved: true, detail: { seconds, helped } };
		}
	},

	clusters: {
		updatable: false,
		uses: (solution) => solution.groups.map((g: { title: string }) => g.title),
		build(date, secret, rest) {
			const p = generateClusters({ bank: clusterBank as unknown as ClusterBank, secret, day: dayNumber(date), rest });
			return { public: { words: p.words, sealed: sealWord(JSON.stringify(p.groups), date) }, solution: { groups: p.groups } };
		},
		verify(solution, detail) {
			const guesses = (Array.isArray(detail?.guesses) ? detail.guesses.slice(0, 8) : []).map(asStrings);
			const r = replayClusters(guesses, solution.groups);
			if (!r.valid) throw new Error('impossible game');
			return { score: clustersScore(r), solved: r.solved, detail: { guesses } };
		}
	},

	weave: {
		// Submitted once, when every word is found. Timed like Pocket, with hints counting as help.
		updatable: false,
		uses: (solution) => [weaveKey(solution)],
		build(date, secret, rest) {
			weaveTrie ??= buildTrie(weaveWords(dictionary));
			const p = generateWeave({ themes: weaveThemes as WeaveTheme[], trie: weaveTrie, secret, day: dayNumber(date), rest });
			return { public: { ...toWeavePublic(p, date, (s) => sealWord(s, date)) }, solution: { words: p.words, paths: p.paths } };
		},
		refresh({ public: pub, solution }, date) {
			weaveTrie ??= buildTrie(weaveWords(dictionary));
			return { public: refreshWeave(pub, solution.words, date, weaveTrie), solution };
		},
		verify(solution, detail) {
			if (!verifyWeave(asStrings(detail?.found), solution).solved) throw new Error('words missing');
			const seconds = Math.max(1, Math.min(86_400, Math.round(Number(detail?.seconds) || 0)));
			const hints = Math.max(0, Math.min(99, Math.round(Number(detail?.hints) || 0)));
			return { score: weaveScore(seconds, hints), solved: true, detail: { seconds, hints, helped: hints > 0 } };
		}
	},

	// Spots and Sudoku: one puzzle per level per day, each with its own leaderboard ("spots-easy" and so on).
	...Object.fromEntries(SPOTS_LEVELS.map((level) => [`spots-${level}`, spotsGame(level)])),
	...Object.fromEntries(SUDOKU_LEVELS.map((level) => [`sudoku-${level}`, sudokuGame(level)]))
};

/** Submitted once, when solved. Any placement that keeps every rule counts, not just the generator's. */
function spotsGame(level: SpotsLevel): ServerGame {
	return {
		updatable: false,
		build(date, secret) {
			const p = generateSpots({ seed: `${secret}:${date}`, level });
			return { public: { ...p.public }, solution: { board: p.public, placements: p.solution.placements } };
		},
		verify(solution, detail) {
			if (!verifySpots(solution.board, detail?.placements).solved) throw new Error('rules broken');
			const seconds = Math.max(1, Math.min(86_400, Math.round(Number(detail?.seconds) || 0)));
			return { score: pocketScore(seconds, false), solved: true, detail: { seconds } };
		}
	};
}

/** Timed like Pocket: the time is the player's own, and any check or reveal ranks after clean solves. */
function sudokuGame(level: SudokuLevel): ServerGame {
	return {
		updatable: false,
		build(date, secret) {
			const p = generateSudoku(`${secret}:${date}`, level);
			return { public: { ...toSudokuPublic(p, (s) => sealWord(s, date)) }, solution: { grid: p.solution, tier: p.tier } };
		},
		verify(solution, detail) {
			const grid = typeof detail?.grid === 'string' ? detail.grid.slice(0, 81) : '';
			if (!verifySudoku(grid, solution.grid).solved) throw new Error('wrong grid');
			const seconds = Math.max(1, Math.min(86_400, Math.round(Number(detail?.seconds) || 0)));
			const helped = detail?.helped === true;
			return { score: pocketScore(seconds, helped), solved: true, detail: { seconds, helped } };
		}
	};
}

export const isGame = (id: string): boolean => Object.hasOwn(SERVER_GAMES, id);

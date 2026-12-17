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
import {
	fillPocket,
	fiverScore,
	pocketScore,
	toPocketPublic,
	verifyPocket,
	type PocketEntry,
	generateSides,
	generateWheel,
	pickFiverAnswer,
	replayFiver,
	sealWord,
	sidesScore,
	toSidesPublic,
	toWheelPublic,
	verifySides,
	verifyWheel,
	generateSudoku,
	SUDOKU_LEVELS,
	toSudokuPublic,
	verifySudoku,
	type SudokuLevel,
	generateSpots,
	SPOTS_LEVELS,
	verifySpots,
	type SpotsLevel
} from '@puzzlebox/engine';

export interface Verified {
	score: number;
	solved: boolean;
	detail: Record<string, unknown>;
}

export interface ServerGame {
	build(date: string, secret: string): { public: Record<string, unknown>; solution: Record<string, unknown> };
	/** Throws on an impossible submission. */
	verify(solution: any, detail: any): Verified;
	/** Whether a later submission may replace an earlier one (true for games played in many sittings). */
	updatable: boolean;
}

const asStrings = (v: unknown): string[] => (Array.isArray(v) ? v.map((s) => String(s).toLowerCase()).slice(0, 500) : []);

export const SERVER_GAMES: Record<string, ServerGame> = {
	fiver: {
		updatable: false,
		build(date, secret) {
			const answer = pickFiverAnswer(fiverAnswers, date, secret);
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
		build(date, secret) {
			const sol = generateWheel({ words: wheelWords, pangrams: wheelPangrams, seed: `${secret}:${date}` });
			return { public: { ...toWheelPublic(sol, date) }, solution: { words: sol.words } };
		},
		verify(solution, detail) {
			const r = verifyWheel(asStrings(detail?.found), solution.words);
			return { score: r.score, solved: r.complete, detail: { found: r.words } };
		}
	},

	foursides: {
		// Submitted once, when solved; players can undo words freely before that.
		updatable: false,
		build(date, secret) {
			const sol = generateSides({ words: sidesWords, seeds: sidesSeeds, seed: `${secret}:${date}` });
			return {
				// The two-word solution is sealed (obfuscated, like Fiver's answer) so it can be shown after solving.
				public: { ...toSidesPublic(sol, date), sealed: sealWord(sol.pair.join(' '), date) },
				solution: { sides: sol.sides, words: sol.words, pair: sol.pair }
			};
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
		build(date, secret) {
			const sol = fillPocket({ entries: pocketWords as unknown as PocketEntry[], seed: `${secret}:${date}` });
			return { public: { ...toPocketPublic(sol, (s) => sealWord(s, date)) }, solution: { grid: sol.grid } };
		},
		verify(solution, detail) {
			const grid = typeof detail?.grid === 'string' ? detail.grid.slice(0, 25) : '';
			if (!verifyPocket(grid, solution.grid).solved) throw new Error('wrong grid');
			const seconds = Math.max(1, Math.min(86_400, Math.round(Number(detail?.seconds) || 0)));
			const helped = detail?.helped === true;
			return { score: pocketScore(seconds, helped), solved: true, detail: { seconds, helped } };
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

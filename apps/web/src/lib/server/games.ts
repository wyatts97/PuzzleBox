/**
 * Server-side game registry: how to check a submitted result, and what each puzzle used up.
 * To add a game: write its rules in packages/engine, then register it here, in builders.ts
 * (which makes the puzzles) and in src/lib/games.ts.
 */
import {
	clustersScore,
	fiverScore,
	pocketScore,
	pocketUses,
	replayClusters,
	replayFiver,
	sidesScore,
	sidesUses,
	SPOTS_LEVELS,
	SUDOKU_LEVELS,
	verifyPocket,
	verifySides,
	verifySpots,
	verifySudoku,
	verifyWeave,
	verifyWheel,
	weaveKey,
	weaveScore,
	wheelKey
} from '@puzzlebox/engine';

export interface Verified {
	score: number;
	solved: boolean;
	detail: Record<string, unknown>;
}

export interface ServerGame {
	/** For games dealt from a list: what a stored puzzle took from it, so it isn't picked again too soon. */
	uses?(solution: any): string[];
	/** Throws on an impossible submission. */
	verify(solution: any, detail: any): Verified;
	/** Whether a later submission may replace an earlier one (true for games played in many sittings). */
	updatable: boolean;
}

const asStrings = (v: unknown): string[] => (Array.isArray(v) ? v.map((s) => String(s).toLowerCase()).slice(0, 500) : []);

export const SERVER_GAMES: Record<string, ServerGame> = {
	fiver: {
		updatable: false,
		uses: (solution) => [solution.answer],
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
		verify(solution, detail) {
			const r = verifyWheel(asStrings(detail?.found), solution.words, solution.bonus);
			return { score: r.score, solved: r.complete, detail: { found: r.words } };
		}
	},

	foursides: {
		// Submitted once, when solved; players can undo words freely before that.
		updatable: false,
		uses: (solution) => sidesUses(solution),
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
		verify(solution, detail) {
			if (!verifyWeave(asStrings(detail?.found), solution).solved) throw new Error('words missing');
			const seconds = Math.max(1, Math.min(86_400, Math.round(Number(detail?.seconds) || 0)));
			const hints = Math.max(0, Math.min(99, Math.round(Number(detail?.hints) || 0)));
			return { score: weaveScore(seconds, hints), solved: true, detail: { seconds, hints, helped: hints > 0 } };
		}
	},

	// Spots and Sudoku: one puzzle per level per day, each with its own leaderboard ("spots-easy" and so on).
	...Object.fromEntries(SPOTS_LEVELS.map((level) => [`spots-${level}`, spotsGame()])),
	...Object.fromEntries(SUDOKU_LEVELS.map((level) => [`sudoku-${level}`, sudokuGame()]))
};

/** Submitted once, when solved. Any placement that keeps every rule counts, not just the generator's. */
function spotsGame(): ServerGame {
	return {
		updatable: false,
		verify(solution, detail) {
			if (!verifySpots(solution.board, detail?.placements).solved) throw new Error('rules broken');
			const seconds = Math.max(1, Math.min(86_400, Math.round(Number(detail?.seconds) || 0)));
			return { score: pocketScore(seconds, false), solved: true, detail: { seconds } };
		}
	};
}

/** Timed like Pocket: the time is the player's own, and any check or reveal ranks after clean solves. */
function sudokuGame(): ServerGame {
	return {
		updatable: false,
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

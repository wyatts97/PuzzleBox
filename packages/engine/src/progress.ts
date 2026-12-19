import { WHEEL_RANKS } from './wordwheel';

/** What an account carries between devices. Browser and server merge it the same way. */

export interface DayResult {
	/** Fiver: won. Wordwheel: played (found at least one word). Spots: false after giving up. Counts toward the streak. */
	solved: boolean;
	/** What the distribution chart groups by: guesses used, rank name, ... */
	bucket: string;
}

/** Results by date. */
export type Days = Record<string, DayResult>;

export interface Progress {
	name: string;
	/** When the name was last changed (ms), so the newest one wins. */
	nameAt: number;
	/** Results by game: played on the day, and played later from the archive. */
	history: Record<string, Days>;
	archive: Record<string, Days>;
	/** Finished boards by "game:date", so a finished game opens finished everywhere. Unfinished ones stay on their device. */
	boards: Record<string, unknown>;
}

/**
 * How many results to keep for each game: ten years. Streaks and totals are counted from these, so they can't go higher.
 * An account sends them all at once, so BODY_SIZE_LIMIT in the Dockerfile has to allow for it.
 */
export const KEEP_RESULTS = 3650;
/** How far back boards are carried. Older days still show as played. */
export const KEEP_BOARDS_DAYS = 30;

export const emptyProgress = (): Progress => ({ name: '', nameAt: 0, history: {}, archive: {}, boards: {} });

const rankIndex = (r: DayResult) => WHEEL_RANKS.findIndex(([name]) => name === r.bucket);

function mergeDays(game: string, kept: Days = {}, added: Days = {}): Days {
	const all: Days = { ...added, ...kept };
	// Wordwheel is played in many sittings, so its best rank counts rather than its first.
	if (game === 'wordwheel') for (const d of Object.keys(kept)) if (added[d] && rankIndex(added[d]) > rankIndex(kept[d])) all[d] = added[d];
	const newest = Object.keys(all).sort().slice(-KEEP_RESULTS);
	return Object.fromEntries(newest.map((d) => [d, all[d]]));
}

function mergeGames(kept: Record<string, Days>, added: Record<string, Days>): Record<string, Days> {
	const games = new Set([...Object.keys(kept), ...Object.keys(added)]);
	return Object.fromEntries([...games].map((g) => [g, mergeDays(g, kept[g], added[g])]));
}

/** Combines two copies. A day in both keeps the first copy's result, as on the leaderboards. */
export function mergeProgress(kept: Progress, added: Progress): Progress {
	const boards: Record<string, unknown> = { ...added.boards, ...kept.boards };
	for (const [key, theirs] of Object.entries(added.boards)) {
		const ours = kept.boards[key];
		if (key.startsWith('wordwheel:') && Array.isArray(ours) && Array.isArray(theirs)) boards[key] = [...new Set([...ours, ...theirs])];
	}
	const named = added.nameAt > kept.nameAt || !kept.name ? added : kept;
	return {
		name: named.name,
		nameAt: named.nameAt,
		history: mergeGames(kept.history, added.history),
		archive: mergeGames(kept.archive, added.archive),
		boards
	};
}

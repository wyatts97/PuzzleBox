import { addDays, localDate } from '@puzzlebox/engine';
import { load, save } from './storage';

export interface DayResult {
	/** Fiver: won. Wordwheel: played (found at least one word). Spots: false after giving up. Counts toward the streak. */
	solved: boolean;
	/** What the distribution chart groups by: guesses used, rank name, ... */
	bucket: string;
}

type History = Record<string, DayResult>;

const KEEP_DAYS = 400;

export function getHistory(game: string): History {
	return load<History>(`history:${game}`, {});
}

/** Results from the archive, kept apart so catching up on old puzzles can't rebuild a streak. */
const getArchive = (game: string): History => load<History>(`archive:${game}`, {});

/** How a day went, whether it was played on the day or from the archive. */
export const getDay = (game: string, date: string): DayResult | undefined => getHistory(game)[date] ?? getArchive(game)[date];

/** Idempotent: re-recording a day just updates it. */
export function recordResult(game: string, date: string, result: DayResult, archived = false): void {
	if (archived) {
		if (!getHistory(game)[date]) save(`archive:${game}`, { ...getArchive(game), [date]: result });
		return;
	}
	const h = getHistory(game);
	h[date] = result;
	const days = Object.keys(h).sort();
	for (const d of days.slice(0, Math.max(0, days.length - KEEP_DAYS))) delete h[d];
	save(`history:${game}`, h);
}

export function getStats(game: string, today = localDate()) {
	const h = getHistory(game);
	const days = Object.keys(h).sort();
	const wins = days.filter((d) => h[d].solved).length;

	// The current streak survives until a day is missed, so start from yesterday if today isn't played yet.
	let streak = 0;
	let cursor = h[today]?.solved ? today : addDays(today, -1);
	while (h[cursor]?.solved) {
		streak++;
		cursor = addDays(cursor, -1);
	}

	let maxStreak = 0;
	let run = 0;
	let prev = '';
	for (const d of days) {
		run = h[d].solved ? (prev && addDays(prev, 1) === d ? run + 1 : 1) : 0;
		if (!h[d].solved) prev = '';
		else prev = d;
		maxStreak = Math.max(maxStreak, run);
	}

	const dist: Record<string, number> = {};
	for (const d of days) dist[h[d].bucket] = (dist[h[d].bucket] ?? 0) + 1;

	return { played: days.length, wins, streak, maxStreak, dist };
}

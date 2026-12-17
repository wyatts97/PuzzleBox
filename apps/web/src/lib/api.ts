import { addDays } from '@puzzlebox/engine';

async function getJson<T>(url: string): Promise<T> {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
	return res.json() as Promise<T>;
}

/** The service worker serves the last good copy when offline. */
export const fetchPuzzle = <T>(game: string, date: string) => getJson<T>(`/api/puzzles/${game}/${date}`);

/** Warm the service-worker cache so tomorrow's puzzle works offline too. */
export function prefetchTomorrow(game: string, date: string): void {
	fetch(`/api/puzzles/${game}/${addDays(date, 1)}`).catch(() => {});
}

export const fetchWords = (game: string) => getJson<string[]>(`/api/words/${game}`);

export interface BoardRow {
	id: string;
	name: string;
	score: number;
	solved: boolean;
	/** Timed games only. */
	seconds: number | null;
	/** Whether checks, reveals or autocheck were used (timed games). */
	helped: boolean;
}

export const fetchLeaderboard = (game: string, date: string) => getJson<BoardRow[]>(`/api/leaderboard/${game}/${date}`);

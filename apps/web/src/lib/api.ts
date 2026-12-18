import { addDays } from '@puzzlebox/engine';
import { getPlayer } from './player';
import type { Period } from './standings';

async function getJson<T>(url: string, headers?: HeadersInit): Promise<T> {
	const res = await fetch(url, { headers });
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

/** Lets the server mark your own row. Sent as a header, so it stays out of addresses and logs. */
const asMe = () => ({ 'x-player-id': getPlayer().id });

export interface BoardRow {
	name: string;
	/** This device's player. */
	me: boolean;
	score: number;
	solved: boolean;
	/** Timed games only. */
	seconds: number | null;
	/** Whether checks, reveals or autocheck were used (timed games). */
	helped: boolean;
}

export const fetchLeaderboard = (game: string, date: string) => getJson<BoardRow[]>(`/api/leaderboard/${game}/${date}`, asMe());

export interface StandingRow {
	name: string;
	me: boolean;
	points: number;
	/** Daily first places. */
	wins: number;
	played: number;
}

/** `game` is a game id, or a card's id for all of its levels; leave it out for every game. */
export const fetchStandings = (period: Period, date: string, game?: string) =>
	getJson<StandingRow[]>(`/api/standings?${new URLSearchParams({ period, date, ...(game && { game }) })}`, asMe());

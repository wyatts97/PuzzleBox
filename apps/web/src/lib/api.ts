import { getPlayer } from './player';
import { drop, load, save } from './storage';
import type { Period } from './standings';

async function getJson<T>(url: string, headers?: HeadersInit, signal?: AbortSignal): Promise<T> {
	const res = await fetch(url, { headers, signal });
	if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
	return res.json() as Promise<T>;
}

/** Long enough for the server to make an old puzzle it doesn't have yet. */
const PATIENCE_MS = 20_000;

/** Gives up in the end, so a connection that's there but going nowhere leads to "Try again". */
async function getSaved<T>(url: string): Promise<T> {
	const stop = new AbortController();
	const timer = setTimeout(() => stop.abort(), PATIENCE_MS);
	try {
		return await getJson<T>(url, undefined, stop.signal);
	} finally {
		clearTimeout(timer);
	}
}

/** The service worker answers with its saved copy when it has one (see offline.ts). */
export async function fetchPuzzle<T>(game: string, date: string): Promise<T> {
	const puzzle = await getSaved<T & { replaced?: number }>(`/api/puzzles/${game}/${date}`);
	// An admin swapped it for a new one after it came out, so moves made on the old one don't fit.
	const key = `${game}:${date}`;
	const { replaced = 0 } = puzzle;
	if (replaced > load(`replaced:${key}`, 0)) {
		drop(key);
		save(`replaced:${key}`, replaced);
	}
	return puzzle;
}

export const fetchWords = (game: string) => getSaved<string[]>(`/api/words/${game}`);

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

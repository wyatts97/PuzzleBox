import { addDays, dayNumber, EPOCH, weekStart } from '@puzzlebox/engine';
import { GAMES, LEVELLED } from '#lib/games.ts';
import type { AdminAction } from './admin';
import { config, serverToday } from './config';
import { db } from './db';
import { swappable, topUp, type Swappable } from './puzzles';

/** How far ahead the admin page can look and make puzzles. */
const MAX_AHEAD = 60;

export interface AdminGame {
	id: string;
	name: string;
	/** "easy" and so on, for games with levels. */
	level: string;
}

/** Every puzzle of the day, in the order of the home page. */
export const ADMIN_GAMES: AdminGame[] = GAMES.filter((g) => g.ready).flatMap((g) =>
	(LEVELLED[g.id] ?? [g.id]).map((id) => ({ id, name: g.name, level: id.slice(g.id.length + 1) }))
);

export const inRange = (date: string): boolean => date >= EPOCH && date <= addDays(serverToday(), MAX_AHEAD);

/** Secrets that anyone can read in the source or the example settings. */
const KNOWN_SECRETS = ['puzzlebox', 'change-me', 'change-me-to-something-random'];

export interface LogEntry {
	id: string;
	at: Date;
	action: AdminAction;
	detail: { game?: string; date?: string };
}

export async function dashboard() {
	const sql = db();
	const today = serverToday();
	const monday = weekStart(today);
	const last = addDays(today, config.daysAhead);
	const [[people], played, made, log] = await Promise.all([
		sql<{ today: number; week: number; total: number }[]>`
			select count(distinct player_id) filter (where day = ${today})::int as today,
				count(distinct player_id)::int as week,
				(select count(*) from players)::int as total
			from results where day >= ${monday}`,
		sql<{ game: string; today: number; week: number; solved: number }[]>`
			select game, count(*) filter (where day = ${today})::int as today, count(*)::int as week, count(*) filter (where solved)::int as solved
			from results where day >= ${monday} group by game`,
		sql<{ game: string; day: string }[]>`select game, day from puzzles where day >= ${today} and day <= ${last}`,
		sql<LogEntry[]>`select id::text, at, action, detail from admin_log order by id desc limit 8`
	]);

	const have = new Set(made.map((p) => `${p.game}:${p.day}`));
	const days = Array.from({ length: config.daysAhead + 1 }, (_, i) => addDays(today, i));
	const missing = days.flatMap((date) => ADMIN_GAMES.filter((g) => !have.has(`${g.id}:${date}`)).map((g) => ({ game: g.id, date })));
	const firstGap = missing[0]?.date;
	return {
		today,
		people,
		games: ADMIN_GAMES.map((g) => {
			const p = played.find((r) => r.game === g.id);
			return { ...g, today: p?.today ?? 0, week: p?.week ?? 0, solved: p?.solved ?? 0 };
		}),
		/** The last day that every game has a puzzle for, or empty if today isn't complete. */
		readyUntil: firstGap ? (firstGap > today ? addDays(firstGap, -1) : '') : last,
		wanted: last,
		missing: missing.length,
		topUp: { ...topUp },
		knownSecret: KNOWN_SECRETS.includes(config.secret),
		log: log.map((l) => ({ ...l }))
	};
}

const SPAN = 14;

export interface Cell {
	date: string;
	made: boolean;
	swapped: boolean;
	plays: number;
}

/** Two weeks of puzzles, one row per game. */
export async function calendar(asked: string | null) {
	const sql = db();
	const today = serverToday();
	const start = asked && inRange(asked) ? asked : addDays(today, -1) >= EPOCH ? addDays(today, -1) : today;
	const dates = Array.from({ length: SPAN }, (_, i) => addDays(start, i)).filter(inRange);
	const end = dates[dates.length - 1];
	const [made, played] = await Promise.all([
		sql<{ game: string; day: string; swaps: number }[]>`select game, day, swaps from puzzles where day >= ${start} and day <= ${end}`,
		sql<{ game: string; day: string; plays: number }[]>`
			select game, day, count(*)::int as plays from results where day >= ${start} and day <= ${end} group by game, day`
	]);
	const swaps = new Map(made.map((p) => [`${p.game}:${p.day}`, p.swaps]));
	const plays = new Map(played.map((p) => [`${p.game}:${p.day}`, p.plays]));
	const before = addDays(start, -SPAN);
	const after = addDays(start, SPAN);
	return {
		today,
		dates,
		rows: ADMIN_GAMES.map((g) => ({
			...g,
			cells: dates.map((date): Cell => {
				const key = `${g.id}:${date}`;
				return { date, made: swaps.has(key), swapped: (swaps.get(key) ?? 0) > 0, plays: plays.get(key) ?? 0 };
			})
		})),
		previous: start > EPOCH ? (before > EPOCH ? before : EPOCH) : null,
		next: inRange(after) ? after : null
	};
}

export async function puzzleDetail(game: string, date: string) {
	const sql = db();
	const [[puzzle], [results]] = await Promise.all([
		sql<{ public: Record<string, any>; solution: Record<string, any>; swaps: number; replaced: number; created_at: Date }[]>`
			select public, solution, swaps, jsonb_array_length(replaced) as replaced, created_at from puzzles where game = ${game} and day = ${date}`,
		sql<{ plays: number; solved: number }[]>`
			select count(*)::int as plays, count(*) filter (where solved)::int as solved from results where game = ${game} and day = ${date}`
	]);
	const state: Swappable = swappable(date);
	const today = serverToday();
	return {
		game: ADMIN_GAMES.find((g) => g.id === game)!,
		date,
		number: dayNumber(date),
		state,
		status: date < today ? 'Over' : date === today ? 'Out now' : state === 'live' ? 'Out tomorrow' : 'Not out yet',
		results: { ...results },
		puzzle: puzzle ? { ...puzzle } : null,
		previous: inRange(addDays(date, -1)) ? addDays(date, -1) : null,
		next: inRange(addDays(date, 1)) ? addDays(date, 1) : null
	};
}

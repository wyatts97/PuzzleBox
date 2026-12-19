import { addDays, dayNumber } from '@puzzlebox/engine';
import { config, serverToday } from './config';
import { db } from './db';
import { SERVER_GAMES } from './games';
import { buildPuzzle, refreshPuzzle } from './generator';

export interface StoredPuzzle {
	number: number;
	public: Record<string, unknown>;
	solution: Record<string, any>;
	/** How often an admin swapped it. */
	swaps: number;
	/** Solutions of the puzzles that were out before this one, if it was swapped on its day. */
	replaced: Record<string, any>[];
}

async function stored(game: string, date: string): Promise<StoredPuzzle | undefined> {
	const [row] = await db()<StoredPuzzle[]>`
		select number, public, solution, swaps, replaced from puzzles where game = ${game} and day = ${date}`;
	return row;
}

/** New puzzles are made one at a time, because each looks at what the others used. */
let last: Promise<unknown> = Promise.resolve();

/** Returns the stored puzzle, generating and storing it first if needed. */
export async function getPuzzle(game: string, date: string): Promise<StoredPuzzle> {
	const found = await stored(game, date);
	if (found) return found;
	return inTurn(() => makePuzzle(game, date));
}

function inTurn<T>(job: () => Promise<T>): Promise<T> {
	const done = last.then(job);
	last = done.catch(() => {});
	return done;
}

async function makePuzzle(game: string, date: string): Promise<StoredPuzzle> {
	// Someone else may have asked for the same one while this waited its turn.
	const found = await stored(game, date);
	if (found) return found;

	const sql = db();
	const number = dayNumber(date);
	const built = await build(game, date, config.secret);
	await sql`
		insert into puzzles (game, day, number, public, solution)
		values (${game}, ${date}, ${number}, ${sql.json(built.public as any)}, ${sql.json(built.solution as any)})
		on conflict do nothing`;
	// Whatever is stored is the day's puzzle, even if someone else asked for it a moment earlier.
	return (await stored(game, date))!;
}

async function build(game: string, date: string, secret: string) {
	const { uses } = SERVER_GAMES[game];
	const others = uses ? await db()<StoredPuzzle[]>`select number, solution, replaced from puzzles where game = ${game}` : [];
	const past = others.flatMap((p) => [p.solution, ...p.replaced].flatMap((s) => uses!(s).map((key) => [key, p.number] as const)));
	return buildPuzzle({ game, date, number: dayNumber(date), secret, past });
}

/**
 * Whether a day's puzzle can be swapped. Players get puzzles up to a day ahead of the server's date (time
 * zones), and phones save them a day early, so today's and tomorrow's may already be on someone's phone.
 */
export type Swappable = 'free' | 'live' | 'locked';

export function swappable(date: string): Swappable {
	const today = serverToday();
	return date < today ? 'locked' : date <= addDays(today, 1) ? 'live' : 'free';
}

/** Swaps a stored puzzle for a new one. For one that's already out, results from the old one still count. */
export function swapPuzzle(game: string, date: string): Promise<void> {
	return inTurn(async () => {
		const old = await stored(game, date);
		if (!old) return; // nothing made yet, so nothing to swap
		const swaps = old.swaps + 1;
		// What the old one used counts as just used, so the new one is always different.
		const built = await build(game, date, `${config.secret}:swap${swaps}`);
		// Asked again, because making it takes a moment and the day may have turned.
		const state = swappable(date);
		if (state === 'locked') throw new Error('That day is over');
		const sql = db();
		const replaced = state === 'live' ? [old.solution, ...old.replaced] : old.replaced;
		await sql`
			update puzzles set public = ${sql.json(built.public as any)}, solution = ${sql.json(built.solution as any)},
				swaps = ${swaps}, replaced = ${sql.json(replaced as any)}, created_at = now()
			where game = ${game} and day = ${date}`;
	});
}

/** Word lists and clues only change with a new version of the app, so stored puzzles are checked once per start. */
let refreshed = false;

/** How the last top-up went, for the admin page. */
export const topUp = { running: false, error: '' };
let current: Promise<void> | null = null;

/** Makes sure yesterday through `daysAhead` days from now exist for every game. Asking while it's running waits for that run. */
export function provision(): Promise<void> {
	topUp.running = true;
	current ??= makeAll()
		.then(() => void (topUp.error = ''))
		.catch((err: unknown) => {
			topUp.error = err instanceof Error ? err.message : String(err);
			throw err;
		})
		.finally(() => {
			topUp.running = false;
			current = null;
		});
	return current;
}

async function makeAll(): Promise<void> {
	const today = serverToday();
	let made = 0;
	let updated = 0;
	for (let i = -1; i <= config.daysAhead; i++) {
		const date = addDays(today, i);
		for (const game of Object.keys(SERVER_GAMES)) {
			const puzzle = await stored(game, date);
			if (puzzle) {
				const now = refreshed ? null : await refreshPuzzle({ game, date, stored: puzzle });
				if (!now) continue;
				const pub = db().json(now.public as any);
				const solution = db().json(now.solution as any);
				const changed = await db()`
					update puzzles set public = ${pub}, solution = ${solution}
					where game = ${game} and day = ${date} and swaps = ${puzzle.swaps}
						and (public is distinct from ${pub}::jsonb or solution is distinct from ${solution}::jsonb)`;
				updated += changed.count;
				continue;
			}
			await getPuzzle(game, date);
			made++;
		}
	}
	refreshed = true;
	if (made) console.log(`[puzzles] generated ${made} puzzle(s)`);
	if (updated) console.log(`[puzzles] updated the words or clues of ${updated} puzzle(s)`);
}

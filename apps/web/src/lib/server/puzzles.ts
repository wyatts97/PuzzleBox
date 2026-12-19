import { addDays, dayNumber } from '@puzzlebox/engine';
import { config, serverToday } from './config';
import { db } from './db';
import { SERVER_GAMES } from './games';
import { buildPuzzle, refreshPuzzle } from './generator';

export interface StoredPuzzle {
	number: number;
	public: Record<string, unknown>;
	solution: Record<string, any>;
}

async function stored(game: string, date: string): Promise<StoredPuzzle | undefined> {
	const [row] = await db()<StoredPuzzle[]>`
		select number, public, solution from puzzles where game = ${game} and day = ${date}`;
	return row;
}

/** New puzzles are made one at a time, because each looks at what the others used. */
let last: Promise<unknown> = Promise.resolve();

/** Returns the stored puzzle, generating and storing it first if needed. */
export async function getPuzzle(game: string, date: string): Promise<StoredPuzzle> {
	const found = await stored(game, date);
	if (found) return found;
	const made = last.then(() => makePuzzle(game, date));
	last = made.catch(() => {});
	return made;
}

async function makePuzzle(game: string, date: string): Promise<StoredPuzzle> {
	// Someone else may have asked for the same one while this waited its turn.
	const found = await stored(game, date);
	if (found) return found;

	const sql = db();
	const { uses } = SERVER_GAMES[game];
	const number = dayNumber(date);
	const others = uses ? await sql<StoredPuzzle[]>`select number, solution from puzzles where game = ${game}` : [];
	const past = others.flatMap((p) => uses!(p.solution).map((key) => [key, p.number] as const));
	const built = await buildPuzzle({ game, date, number, secret: config.secret, past });
	await sql`
		insert into puzzles (game, day, number, public, solution)
		values (${game}, ${date}, ${number}, ${sql.json(built.public as any)}, ${sql.json(built.solution as any)})
		on conflict do nothing`;
	// Whatever is stored is the day's puzzle, even if someone else asked for it a moment earlier.
	return (await stored(game, date))!;
}

/** Word lists and clues only change with a new version of the app, so stored puzzles are checked once per start. */
let refreshed = false;

/** Makes sure yesterday through `daysAhead` days from now exist for every game. */
export async function provision(): Promise<void> {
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
					where game = ${game} and day = ${date}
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

import { addDays, dayNumber } from '@puzzlebox/engine';
import { config, serverToday } from './config';
import { db } from './db';
import { SERVER_GAMES } from './games';

export interface StoredPuzzle {
	number: number;
	public: Record<string, unknown>;
	solution: Record<string, any>;
}

/** Returns the stored puzzle, generating and storing it first if needed. */
export async function getPuzzle(game: string, date: string): Promise<StoredPuzzle> {
	const sql = db();
	const rows = await sql<StoredPuzzle[]>`
		select number, public, solution from puzzles where game = ${game} and day = ${date}`;
	if (rows.length) return rows[0];

	const built = SERVER_GAMES[game].build(date, config.secret);
	const number = dayNumber(date);
	await sql`
		insert into puzzles (game, day, number, public, solution)
		values (${game}, ${date}, ${number}, ${sql.json(built.public as any)}, ${sql.json(built.solution as any)})
		on conflict do nothing`;
	return { number, public: built.public, solution: built.solution };
}

/** Word lists only change with a new version of the app, so stored puzzles are checked once per start. */
let refreshed = false;

/** Makes sure yesterday through `daysAhead` days from now exist for every game. */
export async function provision(): Promise<void> {
	const today = serverToday();
	let made = 0;
	let updated = 0;
	for (let i = -1; i <= config.daysAhead; i++) {
		const date = addDays(today, i);
		for (const game of Object.keys(SERVER_GAMES)) {
			const [stored] = await db()<StoredPuzzle[]>`
				select number, public, solution from puzzles where game = ${game} and day = ${date}`;
			if (stored) {
				const { refresh } = SERVER_GAMES[game];
				if (refreshed || !refresh) continue;
				const now = refresh(stored, date);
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
	if (updated) console.log(`[puzzles] updated the word list of ${updated} puzzle(s)`);
}

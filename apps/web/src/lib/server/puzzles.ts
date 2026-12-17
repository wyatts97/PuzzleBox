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

/** Makes sure yesterday through `daysAhead` days from now exist for every game. */
export async function provision(): Promise<void> {
	const today = serverToday();
	let made = 0;
	for (let i = -1; i <= config.daysAhead; i++) {
		const date = addDays(today, i);
		for (const game of Object.keys(SERVER_GAMES)) {
			const exists = await db()`select 1 from puzzles where game = ${game} and day = ${date}`;
			if (exists.length) continue;
			await getPuzzle(game, date);
			made++;
		}
	}
	if (made) console.log(`[puzzles] generated ${made} puzzle(s)`);
}

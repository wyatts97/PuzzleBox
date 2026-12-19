import { error, json } from '@sveltejs/kit';
import { db } from '#lib/server/db.ts';
import { SERVER_GAMES, type Verified } from '#lib/server/games.ts';
import { getPuzzle } from '#lib/server/puzzles.ts';
import { assertGame, assertPlayableDate, assertPlayer, assertStillCounts } from '#lib/server/validate.ts';
import type { RequestHandler } from './$types';

/** Records a player's result. The server recomputes the score from the moves; the client's claim is ignored. */
export const POST: RequestHandler = async ({ request }) => {
	const body = await request.json().catch(() => error(400, 'Expected JSON'));
	const { game, date } = body ?? {};
	if (typeof game !== 'string' || typeof date !== 'string') error(400, 'game and date are required');
	assertGame(game);
	assertPlayableDate(date);
	assertStillCounts(date);
	const player = assertPlayer(body.playerId, body.name);

	const puzzle = await getPuzzle(game, date);
	const g = SERVER_GAMES[game];
	// If the puzzle was swapped on its day, the result may be for an earlier one. The best match is the one that was played.
	const fits = [puzzle.solution, ...puzzle.replaced].flatMap((solution): Verified[] => {
		try {
			return [g.verify(solution, body.detail)];
		} catch {
			return [];
		}
	});
	if (!fits.length) error(400, 'That result is not possible for this puzzle');
	const v = fits.reduce((best, next) => (next.score > best.score ? next : best));

	const sql = db();
	await sql`
		insert into players (id, name) values (${player.id}, ${player.name})
		on conflict (id) do update set name = excluded.name`;

	const detail = sql.json(v.detail as any);
	if (g.updatable) {
		await sql`
			insert into results (player_id, game, day, score, solved, detail)
			values (${player.id}, ${game}, ${date}, ${v.score}, ${v.solved}, ${detail})
			on conflict (player_id, game, day) do update
			set score = excluded.score, solved = excluded.solved, detail = excluded.detail, submitted_at = now()
			-- One account can play on two devices: the one that's behind must not undo the other.
			where excluded.score >= results.score`;
	} else {
		// First result stands: no replaying a lost game for a better score.
		await sql`
			insert into results (player_id, game, day, score, solved, detail)
			values (${player.id}, ${game}, ${date}, ${v.score}, ${v.solved}, ${detail})
			on conflict (player_id, game, day) do nothing`;
	}

	return json({ score: v.score, solved: v.solved });
};

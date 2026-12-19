import { json } from '@sveltejs/kit';
import { getPuzzle } from '#lib/server/puzzles.ts';
import { assertGame, assertPlayableDate } from '#lib/server/validate.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
	const { game, date } = params;
	assertGame(game);
	assertPlayableDate(date);
	const puzzle = await getPuzzle(game, date);
	return json(
		// `replaced` tells a phone that started the old puzzle to start again (see api.ts).
		{ game, date, number: puzzle.number, ...puzzle.public, ...(puzzle.replaced.length && { replaced: puzzle.replaced.length }) },
		{ headers: { 'cache-control': 'private, max-age=300' } }
	);
};

import { error, json } from '@sveltejs/kit';
import { isIsoDate } from '@puzzlebox/engine';
import { logAdmin } from '#lib/server/admin.ts';
import { inRange } from '#lib/server/admin-data.ts';
import { getPuzzle, swappable, swapPuzzle } from '#lib/server/puzzles.ts';
import { assertGame } from '#lib/server/validate.ts';
import type { RequestHandler } from './$types';

/** Makes a day's puzzle, or swaps it for a new one. `live` confirms swapping one that players may already have. */
export const POST: RequestHandler = async ({ request }) => {
	const { action, game, date, live } = (await request.json().catch(() => null)) ?? {};
	if (typeof game !== 'string' || typeof date !== 'string') error(400, 'game and date are required');
	assertGame(game);
	if (!isIsoDate(date) || !inRange(date)) error(400, 'That day is out of range');

	if (action === 'make') {
		await getPuzzle(game, date);
		await logAdmin('make', { game, date });
	} else if (action === 'swap') {
		const state = swappable(date);
		if (state === 'locked') error(409, 'That day is over, so its puzzle can’t change.');
		if (state === 'live' && live !== true) error(409, 'Players may already have this puzzle. Reload the page and confirm the swap.');
		await swapPuzzle(game, date);
		await logAdmin(state === 'live' ? 'replace' : 'swap', { game, date });
	} else error(400, 'action must be make or swap');
	return json({ ok: true });
};

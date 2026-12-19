import { error } from '@sveltejs/kit';
import { isIsoDate } from '@puzzlebox/engine';
import { inRange, puzzleDetail } from '#lib/server/admin-data.ts';
import { assertGame } from '#lib/server/validate.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params: { game, date } }) => {
	assertGame(game);
	if (!isIsoDate(date) || !inRange(date)) error(404, 'No puzzle for that day');
	return puzzleDetail(game, date);
};

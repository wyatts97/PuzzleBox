import { error } from '@sveltejs/kit';
import { addDays, EPOCH, isIsoDate } from '@puzzlebox/engine';
import { serverToday } from './config';
import { isGame } from './games';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function assertGame(game: string): void {
	if (!isGame(game)) error(404, 'Unknown game');
}

/**
 * Clients ask for their own local date, which can be up to a day ahead of the
 * server's. Anything further out is refused so future answers can't be peeked.
 */
export function assertPlayableDate(date: string): void {
	if (!isIsoDate(date)) error(400, 'Date must be YYYY-MM-DD');
	if (date < EPOCH) error(404, 'No puzzles before the first day');
	if (date > addDays(serverToday(), 1)) error(403, 'That puzzle is not out yet');
}

export function assertPlayer(id: unknown, name: unknown): { id: string; name: string } {
	if (typeof id !== 'string' || !UUID_RE.test(id)) error(400, 'Bad player id');
	const clean = typeof name === 'string' ? name.trim().slice(0, 24) : '';
	return { id, name: clean || 'Player' };
}

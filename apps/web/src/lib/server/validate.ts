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

/** How long a result can arrive after its day: enough for a phone that was offline for a while. */
const LATE_DAYS = 7;

/** Old puzzles can be played from the archive, but only for fun: they never reach the leaderboards. */
export function assertStillCounts(date: string): void {
	if (date < addDays(serverToday(), -LATE_DAYS)) error(403, 'That day is closed');
}

/**
 * The id the caller says is theirs, or null. A player's id is all it takes to post as them, so
 * responses must never contain one: mark the caller's own rows with `me` instead. The one exception is
 * signing in (accounts.ts), which hands a device the player behind the username and password.
 */
export function callerId(request: Request): string | null {
	const id = request.headers.get('x-player-id') ?? '';
	return UUID_RE.test(id) ? id.toLowerCase() : null;
}

export function assertPlayer(id: unknown, name: unknown): { id: string; name: string } {
	if (typeof id !== 'string' || !UUID_RE.test(id)) error(400, 'Bad player id');
	const clean = typeof name === 'string' ? name.trim().slice(0, 24) : '';
	return { id, name: clean || 'Player' };
}

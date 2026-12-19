import { addDays, localDate } from '@puzzlebox/engine';
import { DATA, keep } from './cache';
import { GAMES, LEVELLED } from './games';

const KEEP_MS = 30 * 24 * 60 * 60 * 1000;

let savedFor = '';
let running = false;

/**
 * Saves today's and tomorrow's puzzle for every game and level, opened or not, so they can all be
 * played offline. Call it whenever the app opens or gets a connection: it only fetches what's missing.
 */
export async function saveAhead(): Promise<void> {
	const today = localDate();
	// Browsers only offer `caches` on secure (HTTPS) addresses, as with the service worker.
	if (running || savedFor === today || document.hidden || !navigator.onLine || !('caches' in window)) return;
	running = true;
	try {
		const cache = await caches.open(DATA);
		const ids = GAMES.filter((g) => g.ready).flatMap((g) => LEVELLED[g.id] ?? [g.id]);
		const wanted = ['/api/words/fiver', ...[today, addDays(today, 1)].flatMap((date) => ids.map((id) => `/api/puzzles/${id}/${date}`))];
		let all = true;
		// One at a time, so a game that's opening doesn't have to share the connection with all of them.
		for (const url of wanted) {
			if (await cache.match(url, { ignoreVary: true })) continue;
			if (!(await keep(cache, url, await fetch(url, { priority: 'low' })))) all = false;
		}
		if (all) savedFor = today;
		await dropOld(cache);
	} catch {
		// Offline or out of space: the next call carries on from here.
	} finally {
		running = false;
	}
}

/** Puzzles saved over a month ago. Opening one saves it again. */
async function dropOld(cache: Cache): Promise<void> {
	for (const request of await cache.keys()) {
		const at = Date.parse((await cache.match(request))?.headers.get('date') ?? '');
		if (Date.now() - at > KEEP_MS) await cache.delete(request);
	}
}

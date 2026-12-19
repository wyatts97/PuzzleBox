import { getPlayer } from './player';
import { load, save } from './storage';

interface Pending {
	game: string;
	date: string;
	detail: unknown;
	at: number;
}

type Outbox = Record<string, Pending>;

export const SYNCED_EVENT = 'pb:synced';

let timer: ReturnType<typeof setTimeout> | undefined;

/**
 * Queue a result for the server. Works offline: the queue is flushed when the connection returns.
 * `wait` (ms) holds off sending so a run of results goes as one; the result is saved here right away either way.
 */
export function submitResult(game: string, date: string, detail: unknown, wait = 0): void {
	const out = load<Outbox>('outbox', {});
	out[`${game}:${date}`] = { game, date, detail, at: Date.now() };
	save('outbox', out);
	clearTimeout(timer);
	if (wait) timer = setTimeout(flush, wait);
	else void flush();
}

let running: Promise<void> | null = null;
let again = false;

/** Sends what's queued. Asking while it's already sending makes it look once more, so nothing just added is left behind. */
export function flush(): Promise<void> {
	again = true;
	running ??= (async () => {
		try {
			while (again) {
				again = false;
				await send();
			}
		} finally {
			running = null;
		}
	})();
	return running;
}

async function send(): Promise<void> {
	if (!navigator.onLine) return;
	let sent = 0;
	const player = getPlayer();
	for (const [key, p] of Object.entries(load<Outbox>('outbox', {}))) {
		let res: Response;
		try {
			res = await fetch('/api/results', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ playerId: player.id, name: player.name, game: p.game, date: p.date, detail: p.detail }),
				keepalive: true // finishes even if the app is closed meanwhile
			});
		} catch {
			break; // offline again; try later
		}
		// Drop on success, and on 4xx (retrying a rejected result never helps).
		if (res.ok || (res.status >= 400 && res.status < 500)) {
			const cur = load<Outbox>('outbox', {});
			if (cur[key]?.at === p.at) {
				delete cur[key];
				save('outbox', cur);
			}
			if (res.ok) sent++;
		}
	}
	if (sent) window.dispatchEvent(new CustomEvent(SYNCED_EVENT));
}

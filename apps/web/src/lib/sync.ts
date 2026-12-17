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

/** Queue a result for the server. Works offline: the queue is flushed when the connection returns. */
export function submitResult(game: string, date: string, detail: unknown): void {
	const out = load<Outbox>('outbox', {});
	out[`${game}:${date}`] = { game, date, detail, at: Date.now() };
	save('outbox', out);
	void flush();
}

let flushing = false;

export async function flush(): Promise<void> {
	if (flushing || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
	flushing = true;
	let sent = 0;
	try {
		const player = getPlayer();
		for (const [key, p] of Object.entries(load<Outbox>('outbox', {}))) {
			let res: Response;
			try {
				res = await fetch('/api/results', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ playerId: player.id, name: player.name, game: p.game, date: p.date, detail: p.detail })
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
	} finally {
		flushing = false;
	}
	if (sent) window.dispatchEvent(new CustomEvent(SYNCED_EVENT));
}

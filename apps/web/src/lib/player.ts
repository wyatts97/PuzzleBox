import { load, save } from './storage';

export interface Player {
	id: string;
	name: string;
	/** When the name was last changed, so an account's devices agree on the newest one. */
	nameAt?: number;
}

function uuid(): string {
	if ('randomUUID' in crypto) {
		try {
			return crypto.randomUUID();
		} catch {
			// randomUUID needs a secure context (HTTPS); fall through over plain HTTP
		}
	}
	const b = crypto.getRandomValues(new Uint8Array(16)); // unlike randomUUID, works everywhere
	b[6] = (b[6] & 0x0f) | 0x40;
	b[8] = (b[8] & 0x3f) | 0x80;
	const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
	return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Players are anonymous: a random id on this device plus a display name. An account brings its own (see account.ts). */
export function getPlayer(): Player {
	let p = load<Player | null>('player', null);
	if (!p) {
		const id = uuid();
		p = { id, name: `Player ${id.slice(0, 4).toUpperCase()}` };
		save('player', p);
	}
	return p;
}

/** Whether the name is still the one a new player is given. */
export const isDefaultName = (name: string): boolean => /^Player [0-9A-F]{4}$/.test(name);

export function setPlayerName(name: string): Player {
	const p = { ...getPlayer(), name: name.trim().slice(0, 24) || getPlayer().name, nameAt: Date.now() };
	save('player', p);
	return p;
}

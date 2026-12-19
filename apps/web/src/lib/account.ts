import { addDays, emptyProgress, KEEP_BOARDS_DAYS, localDate, mergeProgress, type Days, type Progress } from '@puzzlebox/engine';
import { playDay } from './day';
import { getPlayer, isDefaultName, type Player } from './player';
import { getDay, RECORDED_EVENT } from './stats';
import { clearAll, freeze, load, loadAll, save } from './storage';
import { flush } from './sync';

/**
 * Optional accounts (ACCOUNTS_ENABLED on the server). Signing in makes this device play as the
 * account's player, and keeps its results, finished boards and name the same on every device.
 * Games still save here first, so everything works offline; without an account none of this runs.
 */
export interface Account {
	username: string;
}

/** Sent when progress from another device has been saved here. */
export const PROGRESS_EVENT = 'pb:progress';

/** Choices about this device rather than its player: they stay when someone signs in or out. */
const DEVICE_KEYS = ['theme', 'style', 'contrast', 'icon', 'migrations'];

export const getAccount = (): Account | null => load<Account | null>('account', null);

/** Whether anything has been played here, which signing in could add to the account. */
export const hasProgress = (): boolean => Object.keys(loadAll('history:')).length + Object.keys(loadAll('archive:')).length > 0;

async function post(path: string, body: unknown): Promise<Player & Account> {
	let res: Response;
	try {
		res = await fetch(`/api/account/${path}`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', 'x-player-id': getPlayer().id },
			body: JSON.stringify(body)
		});
	} catch {
		throw new Error('Couldn’t reach the server. Check your connection and try again.');
	}
	const reply = await res.json().catch(() => null);
	if (!res.ok || !reply) throw new Error(reply?.message ?? 'Something went wrong. Try again.');
	return reply;
}

/** Makes an account for the player already on this device, so their progress becomes the account's. */
export async function signUp(username: string, password: string): Promise<void> {
	const player = getPlayer();
	const name = isDefaultName(player.name) ? username.trim() : player.name;
	const made = await post('sign-up', { username, password, name });
	save('player', { id: made.id, name: made.name, nameAt: Date.now() });
	save('account', { username: made.username });
	await syncProgress();
}

/** Plays as the account from now on. `keep` adds this device's progress to it; otherwise that progress is deleted. */
export async function signIn(username: string, password: string, keep: boolean): Promise<void> {
	await flush(); // results still waiting here belong to the player who earned them
	const account = await post('sign-in', { username, password, keep });
	if (!keep) clearAll(DEVICE_KEYS);
	// No nameAt, so the account's own name wins.
	save('player', { id: account.id, name: account.name });
	save('account', { username: account.username });
	await syncProgress();
}

/** Takes the account's progress off this device. Returns false if it couldn't all be saved to the account first. */
export async function signOut(force = false): Promise<boolean> {
	await flush();
	if (!(await syncProgress()) && !force) return false;
	clearAll(DEVICE_KEYS);
	return true;
}

// ---- progress ----

function collect(): Progress {
	const { name, nameAt = 0 } = getPlayer();
	const progress: Progress = { ...emptyProgress(), name, nameAt, history: loadAll<Days>('history:'), archive: loadAll<Days>('archive:') };
	const oldest = addDays(localDate(), -KEEP_BOARDS_DAYS);
	for (const game of new Set([...Object.keys(progress.history), ...Object.keys(progress.archive)])) {
		for (const [date, board] of Object.entries(loadAll<unknown>(`${game}:`))) {
			// Only finished ones: two half-played boards can't be merged.
			if (date >= oldest && getDay(game, date) && !load(`replaced:${game}:${date}`, 0)) progress.boards[`${game}:${date}`] = board;
		}
	}
	return progress;
}

/** Same contents, whatever order the keys are in (the database sorts them its own way). */
function same(a: unknown, b: unknown): boolean {
	if (a === b) return true;
	if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
	const keys = Object.keys(a);
	return keys.length === Object.keys(b).length && keys.every((k) => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** Saves what's new and returns the keys that changed. */
function apply(progress: Progress): string[] {
	const changed: string[] = [];
	const put = (key: string, value: unknown) => {
		if (same(load(key, null), value)) return;
		save(key, value);
		changed.push(key);
	};
	for (const [game, days] of Object.entries(progress.history)) put(`history:${game}`, days);
	for (const [game, days] of Object.entries(progress.archive)) put(`archive:${game}`, days);
	// A board from before a puzzle was swapped doesn't fit the new one.
	for (const [key, board] of Object.entries(progress.boards)) if (!load(`replaced:${key}`, 0)) put(key, board);
	const player = getPlayer();
	if (progress.name && progress.name !== player.name) put('player', { ...player, name: progress.name, nameAt: progress.nameAt });
	return changed;
}

async function sync(): Promise<boolean> {
	if (!getAccount()) return false;
	const { id } = getPlayer();
	try {
		const res = await fetch('/api/account/sync', {
			method: 'POST',
			headers: { 'content-type': 'application/json', 'x-player-id': id },
			body: JSON.stringify(collect())
		});
		// The account was removed on the server. Carry on as a player without one.
		if (res.status === 401) save('account', null);
		if (!res.ok) return false;
		const theirs: Progress = await res.json();
		if (getPlayer().id !== id) return false; // signed out while waiting
		// Merged again, because a game may have finished here in the meantime.
		const changed = apply(mergeProgress(theirs, collect()));
		if (!changed.length) return true;

		// If the game on screen was finished on another device, show that instead.
		const game = /^\/play\/([^/]+)/.exec(location.pathname)?.[1];
		if (game && changed.some((key) => key.startsWith(game) && key.endsWith(`:${playDay().date}`))) {
			freeze();
			location.reload();
		} else window.dispatchEvent(new CustomEvent(PROGRESS_EVENT));
		return true;
	} catch {
		return false; // offline: the next sync sends everything
	}
}

/** One sync at a time, so each starts from what the last one saved. */
let last: Promise<unknown> = Promise.resolve();

/** Sends this device's progress to the account and saves what comes back. False if it didn't work. */
export function syncProgress(): Promise<boolean> {
	const next = last.then(sync);
	last = next;
	return next;
}

const QUIET_MS = 60_000;

/** Keeps a signed-in device up to date: when the app opens, comes back, gets a connection or finishes a game. */
export function watchProgress(): () => void {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let lastAt = Date.now();
	const now = () => {
		lastAt = Date.now();
		void syncProgress();
	};
	// A moment later, so the board is saved too and a run of Wordwheel words goes as one.
	const soon = () => {
		clearTimeout(timer);
		timer = setTimeout(now, 1500);
	};
	const onShow = () => {
		if (!document.hidden && Date.now() - lastAt > QUIET_MS) now();
	};
	now();
	window.addEventListener('online', now);
	window.addEventListener(RECORDED_EVENT, soon);
	document.addEventListener('visibilitychange', onShow);
	return () => {
		clearTimeout(timer);
		window.removeEventListener('online', now);
		window.removeEventListener(RECORDED_EVENT, soon);
		document.removeEventListener('visibilitychange', onShow);
	};
}

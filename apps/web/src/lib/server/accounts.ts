import { error } from '@sveltejs/kit';
import { addDays, emptyProgress, isIsoDate, KEEP_BOARDS_DAYS, mergeProgress, type Days, type Progress } from '@puzzlebox/engine';
import { config, serverToday } from './config';
import { db } from './db';
import { isGame } from './games';

/**
 * Optional accounts, off unless ACCOUNTS_ENABLED is set. Anyone can still play without one.
 *
 * A player's id is already the secret that lets a device post as them, so signing in only has to hand
 * that id to another device. There are no sessions or cookies. The cost is that a device stays signed
 * in until someone signs out on it.
 */

export function assertAccountsOn(): void {
	if (!config.accounts) error(404, 'Accounts are turned off on this server');
}

const USERNAME_RE = /^[a-z0-9_-]{3,20}$/;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 200;

// ---- passwords ----

// docker/reset-password.js writes the same format: change them together.
const ROUNDS = 600_000;

const toHex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16));

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<string> {
	const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
	return toHex(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)));
}

async function hashPassword(password: string): Promise<string> {
	const salt = crypto.getRandomValues(new Uint8Array(16));
	return `pbkdf2:${ROUNDS}:${toHex(salt)}:${await derive(password, salt, ROUNDS)}`;
}

async function passwordMatches(password: string, stored: string): Promise<boolean> {
	const [, rounds, salt, hash] = stored.split(':');
	const tried = await derive(password, fromHex(salt), Number(rounds));
	// Compare every character, so the time taken says nothing about how many were right.
	let diff = tried.length ^ hash.length;
	for (let i = 0; i < tried.length; i++) diff |= tried.charCodeAt(i) ^ hash.charCodeAt(i);
	return diff === 0;
}

// ---- guessing ----

const TRIES = 10;
const WINDOW_MS = 15 * 60 * 1000;
const tries = new Map<string, { count: number; until: number }>();

/** Counts a try before it's checked, so many at once can't slip past the limit. */
function countTry(username: string): void {
	const now = Date.now();
	for (const [name, t] of tries) if (t.until < now) tries.delete(name);
	const t = tries.get(username) ?? { count: 0, until: now + WINDOW_MS };
	if (t.count >= TRIES) error(429, 'Too many tries. Wait 15 minutes, then try again.');
	t.count++;
	tries.set(username, t);
}

// ---- signing up and in ----

export interface SignedIn {
	id: string;
	username: string;
	name: string;
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const usernameOf = (v: unknown) => text(v).trim().toLowerCase();

/** Gives this device's player a username and password, so what it has already played comes along. */
export async function signUp(body: Record<string, unknown>, player: { id: string; name: string }): Promise<SignedIn> {
	const username = usernameOf(body.username);
	const password = text(body.password);
	if (!USERNAME_RE.test(username)) error(400, 'Usernames are 3 to 20 letters, numbers, dashes or underscores.');
	if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) error(400, `Use a password of at least ${PASSWORD_MIN} characters.`);

	const sql = db();
	const [taken] = await sql`select username = ${username} as name from accounts where username = ${username} or player_id = ${player.id}`;
	if (taken) error(409, taken.name ? 'That username is taken.' : 'This device already has an account. Sign in instead.');

	const hash = await hashPassword(password);
	await sql.begin(async (tx) => {
		await tx`
			insert into players (id, name) values (${player.id}, ${player.name})
			on conflict (id) do update set name = excluded.name`;
		// Someone else can take the name while the password is being hashed.
		const made = await tx`
			insert into accounts (username, password, player_id) values (${username}, ${hash}, ${player.id})
			on conflict do nothing`;
		if (!made.count) error(409, 'That username is taken.');
	});
	return { id: player.id, username, name: player.name };
}

/** `deviceId` is the player the device had until now. With `keep`, that player's results move to the account. */
export async function signIn(body: Record<string, unknown>, deviceId: string | null): Promise<SignedIn> {
	const username = usernameOf(body.username);
	const password = text(body.password);
	if (!USERNAME_RE.test(username) || !password || password.length > PASSWORD_MAX) error(401, 'Wrong username or password.');
	countTry(username);

	const sql = db();
	const [account] = await sql`
		select a.password, p.id, p.name from accounts a join players p on p.id = a.player_id
		where a.username = ${username}`;
	if (!account || !(await passwordMatches(password, account.password))) error(401, 'Wrong username or password.');
	tries.delete(username);

	if (body.keep === true && deviceId && deviceId !== account.id) {
		await sql.begin(async (tx) => {
			// Never empty out a player who has an account of their own.
			const [owned] = await tx`select 1 from accounts where player_id = ${deviceId}`;
			if (owned) return;
			await tx`
				insert into results (player_id, game, day, score, solved, detail, submitted_at)
				select ${account.id}::uuid, game, day, score, solved, detail, submitted_at from results where player_id = ${deviceId}
				on conflict do nothing`;
			await tx`delete from players where id = ${deviceId}`;
		});
	}
	return { id: account.id, username, name: account.name };
}

// ---- progress ----

const BOARD_MAX = 4000;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function cleanGames(v: unknown): Record<string, Days> {
	const out: Record<string, Days> = {};
	for (const [game, days] of Object.entries(isObject(v) ? v : {})) {
		if (!isGame(game) || !isObject(days)) continue;
		out[game] = {};
		for (const [date, day] of Object.entries(days)) {
			if (!isIsoDate(date) || !isObject(day) || typeof day.bucket !== 'string') continue;
			out[game][date] = { solved: day.solved === true, bucket: day.bucket.slice(0, 24) };
		}
	}
	return out;
}

/** Keeps only what a device should send: known games, real dates, and boards that are recent and of a sensible size. */
function cleanProgress(v: unknown): Progress {
	if (!isObject(v)) return emptyProgress();
	const boards: Record<string, unknown> = {};
	const oldest = addDays(serverToday(), -KEEP_BOARDS_DAYS);
	const newest = addDays(serverToday(), 1);
	for (const [key, board] of Object.entries(isObject(v.boards) ? v.boards : {})) {
		const [game, date] = key.split(':');
		if (key !== `${game}:${date}` || !isGame(game) || !isIsoDate(date) || date < oldest || date > newest) continue;
		if (JSON.stringify(board).length <= BOARD_MAX) boards[key] = board;
	}
	return {
		name: text(v.name).trim().slice(0, 24),
		// A device with a fast clock shouldn't win forever.
		nameAt: Math.min(Number(v.nameAt) || 0, Date.now()),
		history: cleanGames(v.history),
		archive: cleanGames(v.archive),
		boards
	};
}

/** Merges a device's progress into the account's and returns the result. */
export async function syncProgress(playerId: string | null, sent: unknown): Promise<Progress> {
	const device = cleanProgress(sent);
	const merged = await db().begin(async (tx) => {
		// Locked, so two devices syncing at once can't drop each other's results.
		const [account] = await tx`select progress from accounts where player_id = ${playerId} for update`;
		if (!account) return null;
		const next = mergeProgress(cleanProgress(account.progress), device);
		await tx`update accounts set progress = ${tx.json(next as any)} where player_id = ${playerId}`;
		if (next.name) await tx`update players set name = ${next.name} where id = ${playerId} and name <> ${next.name}`;
		return next;
	});
	return merged ?? error(401, 'That account no longer exists.');
}

import { error, redirect, type Cookies, type RequestEvent } from '@sveltejs/kit';
import { config } from './config';
import { db } from './db';

/**
 * The admin page has one password, set with ADMIN_PASSWORD, and no link to it anywhere in the app.
 * Player accounts can't be used for it: they have no sessions, and a signed-in device stays signed in.
 * Everything lives under /admin, API included, so the cookie is sent nowhere else and one rule in a
 * proxy blocks all of it.
 */
const COOKIE = 'puzzlebox_admin';
const SESSION_DAYS = 7;

/** The only pages that work without signing in. */
const OPEN = ['/admin/sign-in', '/admin/api/sign-in'];

const toHex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const digest = async (text: string) => toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));

/** The password is part of it, so changing the password ends every session. */
const tokenHash = (token: string) => digest(`${token}:${config.adminPassword}`);

async function signedIn(cookies: Cookies): Promise<boolean> {
	const token = cookies.get(COOKIE);
	if (!token) return false;
	const [session] = await db()`select 1 from admin_sessions where token_hash = ${await tokenHash(token)} and expires_at > now()`;
	return !!session;
}

/** Runs before every /admin page and request (hooks.server.ts), so a new one can't forget to ask. */
export async function guardAdmin(event: RequestEvent): Promise<void> {
	if (!config.adminPassword) error(404, 'Not found');
	const route = event.route.id ?? '';
	const { request } = event;
	if (request.method !== 'GET' && request.method !== 'HEAD') {
		// Another site can't send JSON here without the browser asking first, and nothing here says yes.
		// That covers other apps on the same machine too, which share this one's cookies.
		const type = request.headers.get('content-type') ?? '';
		const from = request.headers.get('sec-fetch-site') ?? 'same-origin';
		if (!type.startsWith('application/json') || from !== 'same-origin') error(403, 'Not allowed');
	}
	if (OPEN.includes(route) || (await signedIn(event.cookies))) return;
	if (route.startsWith('/admin/api/')) error(401, 'Sign in first');
	redirect(303, '/admin/sign-in');
}

// ---- signing in ----

const TRIES = 10;
const WINDOW_MS = 15 * 60 * 1000;
let tries = { count: 0, until: 0 };

/** Wrong tries are counted together, since behind a proxy everyone can look like the same visitor. */
export async function signInAdmin({ request, cookies }: RequestEvent, password: unknown): Promise<void> {
	if (tries.until < Date.now()) tries = { count: 0, until: Date.now() + WINDOW_MS };
	if (tries.count >= TRIES) error(429, 'Too many tries. Wait 15 minutes, then try again.');
	// Counted before it's checked, so many at once can't slip past the limit.
	tries.count++;
	if (tries.count === TRIES) await logAdmin('sign-in-locked');

	const [tried, right] = await Promise.all([digest(typeof password === 'string' ? password : ''), digest(config.adminPassword!)]);
	// Compare every character, so the time taken says nothing about how many were right.
	let diff = 0;
	for (let i = 0; i < right.length; i++) diff |= tried.charCodeAt(i) ^ right.charCodeAt(i);
	if (diff !== 0) error(401, 'Wrong password.');
	tries = { count: 0, until: 0 };

	const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
	const sql = db();
	await sql`delete from admin_sessions where expires_at < now()`;
	await sql`insert into admin_sessions (token_hash, expires_at) values (${await tokenHash(token)}, now() + make_interval(days => ${SESSION_DAYS}))`;
	await logAdmin('sign-in');
	cookies.set(COOKIE, token, {
		path: '/admin',
		httpOnly: true,
		sameSite: 'strict',
		maxAge: SESSION_DAYS * 24 * 60 * 60,
		// The server can't see whether a proxy in front uses HTTPS, but the browser says where it is.
		secure: request.headers.get('origin')?.startsWith('https:') ?? false
	});
}

export async function signOutAdmin(cookies: Cookies): Promise<void> {
	const token = cookies.get(COOKIE);
	if (token) await db()`delete from admin_sessions where token_hash = ${await tokenHash(token)}`;
	cookies.delete(COOKIE, { path: '/admin' });
}

// ---- log ----

export type AdminAction = 'sign-in' | 'sign-in-locked' | 'top-up' | 'make' | 'swap' | 'replace';

export async function logAdmin(action: AdminAction, detail: { game?: string; date?: string } = {}): Promise<void> {
	const sql = db();
	await sql`insert into admin_log (action, detail) values (${action}, ${sql.json(detail)})`;
}

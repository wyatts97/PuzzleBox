import { building } from '$app/env';
import { guardAdmin } from '#lib/server/admin.ts';
import { migrate, waitForDb } from '#lib/server/db.ts';
import { provision } from '#lib/server/puzzles.ts';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';

/** The route is checked rather than the address, which can be written in more than one way. */
export const handle: Handle = async ({ event, resolve }) => {
	if (!event.route.id?.startsWith('/admin')) return resolve(event);
	await guardAdmin(event);
	const res = await resolve(event);
	res.headers.set('cache-control', 'no-store');
	res.headers.set('x-frame-options', 'DENY');
	res.headers.set('x-robots-tag', 'noindex');
	return res;
};

export const init: ServerInit = async () => {
	// Pages are prerendered at build time; no database is available then.
	if (building) return;
	await waitForDb();
	await migrate();
	const run = () => provision().catch((err: unknown) => console.error('[puzzles] provisioning failed', err));
	// Not awaited: the server answers straight away, and a puzzle asked for before it's ready is made next.
	void run();
	// Top up future puzzles every 6 hours. unref() so the timer never keeps the process alive on shutdown.
	const timer = setInterval(run, 6 * 60 * 60 * 1000) as unknown as { unref?: () => void };
	timer.unref?.();
};

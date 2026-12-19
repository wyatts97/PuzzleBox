import { building } from '$app/env';
import { migrate, waitForDb } from '#lib/server/db.ts';
import { provision } from '#lib/server/puzzles.ts';
import type { ServerInit } from '@sveltejs/kit/hooks';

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

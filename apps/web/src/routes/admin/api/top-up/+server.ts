import { json } from '@sveltejs/kit';
import { logAdmin } from '#lib/server/admin.ts';
import { provision } from '#lib/server/puzzles.ts';
import type { RequestHandler } from './$types';

/** Starts making the missing puzzles. It can take a while, so the dashboard checks back instead of waiting. */
export const POST: RequestHandler = async () => {
	await logAdmin('top-up');
	provision().catch((err: unknown) => console.error('[puzzles] provisioning failed', err));
	return json({ ok: true });
};

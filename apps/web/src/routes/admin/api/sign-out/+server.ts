import { json } from '@sveltejs/kit';
import { signOutAdmin } from '#lib/server/admin.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ cookies }) => {
	await signOutAdmin(cookies);
	return json({ ok: true });
};

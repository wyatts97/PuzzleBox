import { json } from '@sveltejs/kit';
import { signInAdmin } from '#lib/server/admin.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	const body = await event.request.json().catch(() => null);
	await signInAdmin(event, body?.password);
	return json({ ok: true });
};

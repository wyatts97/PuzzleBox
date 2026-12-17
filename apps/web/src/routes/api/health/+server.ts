import { json } from '@sveltejs/kit';
import { db } from '#lib/server/db.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
	try {
		await db()`select 1`;
		return json({ ok: true });
	} catch {
		return json({ ok: false }, { status: 503 });
	}
};

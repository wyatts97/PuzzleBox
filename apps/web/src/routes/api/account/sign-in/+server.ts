import { error, json } from '@sveltejs/kit';
import { assertAccountsOn, signIn } from '#lib/server/accounts.ts';
import { callerId } from '#lib/server/validate.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	assertAccountsOn();
	const body = await request.json().catch(() => error(400, 'Expected JSON'));
	return json(await signIn(body ?? {}, callerId(request)), { headers: { 'cache-control': 'no-store' } });
};

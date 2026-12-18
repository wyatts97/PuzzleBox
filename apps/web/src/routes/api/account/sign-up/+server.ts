import { error, json } from '@sveltejs/kit';
import { assertAccountsOn, signUp } from '#lib/server/accounts.ts';
import { assertPlayer, callerId } from '#lib/server/validate.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	assertAccountsOn();
	const body = await request.json().catch(() => error(400, 'Expected JSON'));
	return json(await signUp(body ?? {}, assertPlayer(callerId(request), body?.name)), { headers: { 'cache-control': 'no-store' } });
};

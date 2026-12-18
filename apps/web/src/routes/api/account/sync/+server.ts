import { error, json } from '@sveltejs/kit';
import { assertAccountsOn, syncProgress } from '#lib/server/accounts.ts';
import { callerId } from '#lib/server/validate.ts';
import type { RequestHandler } from './$types';

/** A device sends its progress and gets back the account's, with both merged. */
export const POST: RequestHandler = async ({ request }) => {
	assertAccountsOn();
	const body = await request.json().catch(() => error(400, 'Expected JSON'));
	return json(await syncProgress(callerId(request), body), { headers: { 'cache-control': 'no-store' } });
};

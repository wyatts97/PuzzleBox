import { json } from '@sveltejs/kit';
import { config } from '#lib/server/config.ts';
import type { RequestHandler } from './$types';

/** Instance info for the Settings page. Read at runtime, since pages are prerendered at build time. */
export const GET: RequestHandler = () =>
	json({ license: 'AGPL-3.0-or-later', sourceUrl: config.sourceUrl || null, accounts: config.accounts }, { headers: { 'cache-control': 'no-cache' } });

import { json } from '@sveltejs/kit';
import guesses from '@puzzlebox/engine/data/fiver-guesses.json';
import type { RequestHandler } from './$types';

/** Every word accepted as a Fiver guess (not the answers). Cached by the service worker for offline play. */
export const GET: RequestHandler = () =>
	json(guesses, { headers: { 'cache-control': 'public, max-age=86400' } });

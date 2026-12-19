import { longDate } from './day';

/** Sends something to the admin API. Throws with a message to show if it didn't work. */
export async function adminPost(path: string, body: Record<string, unknown> = {}): Promise<void> {
	let res: Response;
	try {
		res = await fetch(`/admin/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
	} catch {
		throw new Error('Couldn’t reach the server. Check your connection and try again.');
	}
	if (res.ok) return;
	if (res.status === 401 && path !== 'sign-in') location.assign('/admin/sign-in'); // the session ran out
	const reply = await res.json().catch(() => null);
	throw new Error(reply?.message ?? 'Something went wrong. Try again.');
}

export const messageOf = (err: unknown): string => (err instanceof Error ? err.message : 'Something went wrong. Try again.');

/** "Fri, Dec 18" in the admin's language. */
export const shortDay = (iso: string): string => longDate(iso, { weekday: 'short', month: 'short', day: 'numeric' });

export const gameName = (g: { name: string; level: string }): string => (g.level ? `${g.name}, ${g.level}` : g.name);

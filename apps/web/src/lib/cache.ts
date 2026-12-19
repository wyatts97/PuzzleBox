/** Where puzzles and word lists are saved for offline play. The service worker and the page both use it. */
export const DATA = 'data-v1';

/** Saves a good answer. A sign-in page from café wifi, say, isn't one. */
export async function keep(cache: Cache, request: Request | string, res: Response): Promise<boolean> {
	if (!res.ok || !res.headers.get('content-type')?.includes('json')) return false;
	await cache.put(request, res.clone());
	return true;
}

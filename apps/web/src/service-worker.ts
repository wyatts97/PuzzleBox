/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
import { assets, immutable, prerendered } from '$app/manifest';
import { version } from '$app/env';
import { DATA, keep } from './lib/cache';

const sw = self as unknown as ServiceWorkerGlobalScope;

const SHELL = `shell-${version}`;
// Manifest paths are relative to the base path, which is "/" here.
const abs = (p: string) => (p.startsWith('/') ? p : `/${p}`);
// App code, static files and every prerendered page: the whole app works offline.
const SHELL_FILES = new Set([...immutable, ...assets, ...prerendered].map((f) => abs(f.path)));

sw.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(SHELL)
			.then((cache) => cache.addAll([...SHELL_FILES]))
			.then(() => sw.skipWaiting())
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k.startsWith('shell-') && k !== SHELL).map((k) => caches.delete(k))))
			.then(() => sw.clients.claim())
	);
});

async function networkFirst(request: Request, cacheName: string): Promise<Response> {
	const cache = await caches.open(cacheName);
	try {
		const res = await fetch(request);
		if (res.ok) await cache.put(request, res.clone());
		return res;
	} catch {
		const hit = await cache.match(request);
		if (hit) return hit;
		throw new Error('offline and not cached');
	}
}

/**
 * The saved copy at once, however weak the signal, and a newer one fetched for next time:
 * a puzzle never changes, though its accepted words or clues can.
 */
async function savedFirst(event: FetchEvent): Promise<Response> {
	const cache = await caches.open(DATA);
	const saved = await cache.match(event.request, { ignoreVary: true });
	const fresh = fetch(event.request).then(async (res) => {
		await keep(cache, event.request, res);
		return res;
	});
	if (!saved) return fresh;
	event.waitUntil(fresh.catch(() => {}));
	return saved;
}

sw.addEventListener('fetch', (event) => {
	const req = event.request;
	if (req.method !== 'GET') return;
	const url = new URL(req.url);
	if (url.origin !== sw.location.origin) return;
	// The admin page is always live and never saved on the device.
	if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) return;

	// Puzzles and word lists.
	if (url.pathname.startsWith('/api/puzzles/') || url.pathname.startsWith('/api/words/')) {
		event.respondWith(savedFirst(event));
		return;
	}
	// Leaderboards, results, health: always live.
	if (url.pathname.startsWith('/api/')) return;

	if (SHELL_FILES.has(url.pathname)) {
		event.respondWith(caches.open(SHELL).then(async (c) => (await c.match(url.pathname)) ?? fetch(req)));
		return;
	}
	event.respondWith(networkFirst(req, SHELL));
});

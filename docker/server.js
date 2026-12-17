// Puzzlebox's entry point: SvelteKit's Node handler, with cache headers that suit an
// installable app served through a CDN or tunnel (Cloudflare, for example).
//
// Without them, a CDN caches the service worker for hours. Installed apps check that
// file to learn a new version exists, so after an upgrade they keep running the old one.
import http from 'node:http';
import process from 'node:process';
import { handler } from './build/handler.js';

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';

const server = http.createServer((req, res) => {
	// Fingerprinted files (/_app/immutable/) never change, and the handler gives them a year-long
	// cache. Everything else (the service worker, pages, manifest, icons) is rechecked on every
	// use; unchanged files cost a quick "not modified" reply. Routes that set their own
	// cache-control, like the puzzle API, replace this default.
	if (!req.url?.startsWith('/_app/immutable/')) res.setHeader('cache-control', 'no-cache');
	handler(req, res, () => {
		res.statusCode = 404;
		res.end();
	});
});

server.listen(port, host, () => console.log(`Listening on http://${host}:${port}`));

// Stop cleanly on `docker compose stop` instead of waiting to be killed.
for (const signal of ['SIGTERM', 'SIGINT']) {
	process.on(signal, () => {
		server.close(() => process.exit(0));
		server.closeIdleConnections();
		setTimeout(() => process.exit(0), 10_000).unref();
	});
}

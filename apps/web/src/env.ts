// SvelteKit 3 environment variables: declared here, read from `$app/env/private`.
// None are `static`, so they are read when the server starts (set them in compose.yaml / .env).
import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	DATABASE_URL: {
		description: 'Postgres connection string, e.g. postgres://user:pass@db:5432/puzzlebox',
		// Optional here so builds (which prerender without a database) don't need it; db.ts checks it at startup.
		schema: (v) => v || undefined
	},
	DATABASE_PASSWORD: {
		description:
			'Postgres password, passed on its own so any characters work (a password inside DATABASE_URL must be URL-encoded). Overrides one in the URL.',
		schema: (v) => v || undefined
	},
	PUZZLE_SECRET: {
		description: 'Seeds every puzzle generator. A different secret gives a different puzzle sequence.',
		schema: (v) => v || 'puzzlebox'
	},
	PUZZLE_TZ: {
		description: 'IANA time zone for the server’s idea of "today".',
		schema: (v) => {
			const tz = v || 'UTC';
			new Intl.DateTimeFormat('en-US', { timeZone: tz }); // throws on an unknown zone
			return tz;
		}
	},
	SOURCE_URL: {
		description: 'Where users can get the source of the version you run (AGPL-3.0 §13). Shown in Settings.',
		schema: (v) => {
			if (!v) return '';
			const url = new URL(v); // throws on garbage
			if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('SOURCE_URL must be an http(s) URL');
			return url.href;
		}
	},
	ACCOUNTS_ENABLED: {
		description: 'Lets players make an account, to carry their progress between devices. Off by default.',
		schema: (v) => {
			const on = (v || 'false').trim().toLowerCase();
			if (['true', '1', 'yes', 'on'].includes(on)) return true;
			if (['false', '0', 'no', 'off'].includes(on)) return false;
			throw new Error('ACCOUNTS_ENABLED must be true or false');
		}
	},
	ADMIN_PASSWORD: {
		description: 'Turns on the admin page at /admin, and is its password. Leave it empty and there is no admin page.',
		schema: (v) => {
			if (v && v.length < 8) throw new Error('ADMIN_PASSWORD must be at least 8 characters');
			return v || undefined;
		}
	},
	PUZZLE_DAYS_AHEAD: {
		description: 'How many days of puzzles to generate in advance.',
		schema: (v) => {
			const n = Number(v ?? 14);
			if (!Number.isInteger(n) || n < 0) throw new Error('PUZZLE_DAYS_AHEAD must be a whole number');
			return n;
		}
	}
});

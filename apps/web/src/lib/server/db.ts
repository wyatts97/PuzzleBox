import postgres from 'postgres';
import { config } from './config';
import init from './migrations/001_init.sql?raw';
import spotsLevels from './migrations/002_spots_levels.sql?raw';
import accounts from './migrations/003_accounts.sql?raw';
import admin from './migrations/004_admin.sql?raw';

/** Ordered migrations. Append new files here; never edit one that has shipped. */
const MIGRATIONS: Array<[id: string, sql: string]> = [
	['001_init', init],
	['002_spots_levels', spotsLevels],
	['003_accounts', accounts],
	['004_admin', admin]
];

let client: postgres.Sql | null = null;

export function db(): postgres.Sql {
	client ??= postgres(config.databaseUrl, {
		max: 10,
		onnotice: () => {},
		// Given separately (not inside the URL) so passwords with @ / % # and so on work as typed.
		password: config.databasePassword
	});
	return client;
}

export async function migrate(): Promise<void> {
	const sql = db();
	await sql`create table if not exists schema_migrations (id text primary key, applied_at timestamptz not null default now())`;
	for (const [id, text] of MIGRATIONS) {
		const done = await sql`select 1 from schema_migrations where id = ${id}`;
		if (done.length) continue;
		await sql.begin(async (tx) => {
			await tx.unsafe(text);
			await tx.unsafe('insert into schema_migrations (id) values ($1)', [id]);
		});
		console.log(`[db] applied migration ${id}`);
	}
}

const WRONG_PASSWORD = '28P01';

const WRONG_PASSWORD_HELP = `[db] Postgres rejected the password for user "puzzlebox".

Postgres only sets its password the first time it creates its data volume, so the
database is probably still using an older POSTGRES_PASSWORD than the one in .env now.
Fix it either way, then restart the app (docker compose restart app):

  - Keep your data: set the database to the password in .env
      docker compose exec db sh -c 'psql -U puzzlebox -d puzzlebox -c "ALTER USER puzzlebox PASSWORD '"'"'$POSTGRES_PASSWORD'"'"'"'

  - Or put POSTGRES_PASSWORD in .env back to the password you first started with.
`;

/** Retries while Postgres is still starting up. A wrong password won't fix itself, so that stops at once. */
export async function waitForDb(attempts = 20, delayMs = 1500): Promise<void> {
	for (let i = 1; ; i++) {
		try {
			await db()`select 1`;
			return;
		} catch (err) {
			if ((err as { code?: string }).code === WRONG_PASSWORD) {
				console.error(WRONG_PASSWORD_HELP);
				throw err;
			}
			if (i >= attempts) throw err;
			console.log(`[db] waiting for database (${i}/${attempts})`);
			await new Promise((r) => setTimeout(r, delayMs));
		}
	}
}

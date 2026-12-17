import postgres from 'postgres';
import { config } from './config';
import init from './migrations/001_init.sql?raw';

/** Ordered migrations. Append new files here; never edit one that has shipped. */
const MIGRATIONS: Array<[id: string, sql: string]> = [['001_init', init]];

let client: postgres.Sql | null = null;

export function db(): postgres.Sql {
	client ??= postgres(config.databaseUrl, { max: 10, onnotice: () => {} });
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

/** Retries while Postgres is still starting up. */
export async function waitForDb(attempts = 20, delayMs = 1500): Promise<void> {
	for (let i = 1; ; i++) {
		try {
			await db()`select 1`;
			return;
		} catch (err) {
			if (i >= attempts) throw err;
			console.log(`[db] waiting for database (${i}/${attempts})`);
			await new Promise((r) => setTimeout(r, delayMs));
		}
	}
}

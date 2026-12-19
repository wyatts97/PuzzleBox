import { ACCOUNTS_ENABLED, ADMIN_PASSWORD, DATABASE_PASSWORD, DATABASE_URL, PUZZLE_DAYS_AHEAD, PUZZLE_SECRET, PUZZLE_TZ, SOURCE_URL } from '$app/env/private';
import { dateInZone } from '@puzzlebox/engine';

export const config = {
	get databaseUrl(): string {
		if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');
		return DATABASE_URL;
	},
	databasePassword: DATABASE_PASSWORD,
	/** Seeds every generator. Change it and your instance gets a different puzzle sequence. */
	secret: PUZZLE_SECRET,
	/** The server's idea of "today", used to stop clients fetching puzzles far in the future. */
	timeZone: PUZZLE_TZ,
	daysAhead: PUZZLE_DAYS_AHEAD,
	/** Whether players can make an account (see accounts.ts). */
	accounts: ACCOUNTS_ENABLED,
	/** The admin page's password. Without one there's no admin page (see admin.ts). */
	adminPassword: ADMIN_PASSWORD,
	/** Source of the running version, offered to users as AGPL-3.0 §13 requires. */
	sourceUrl: SOURCE_URL
};

export const serverToday = () => dateInZone(config.timeZone);

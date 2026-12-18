import { EPOCH, isIsoDate, localDate } from '@puzzlebox/engine';

export interface PlayDay {
	date: string;
	/** A past puzzle opened from the archive. It's saved apart and changes no streak, stats or leaderboard. */
	archived: boolean;
}

/** The day a game page should play: today, or ?date= when it names a past day. */
export function playDay(): PlayDay {
	const today = localDate();
	if (typeof location === 'undefined') return { date: today, archived: false };
	const asked = new URLSearchParams(location.search).get('date') ?? '';
	const archived = isIsoDate(asked) && asked >= EPOCH && asked < today;
	return { date: archived ? asked : today, archived };
}

/** A date as people write it, in the device's language: longDate('2026-12-04') is "Friday, December 4". */
export function longDate(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric' }): string {
	return new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { ...opts, timeZone: 'UTC' });
}

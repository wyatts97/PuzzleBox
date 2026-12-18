/** Puzzle #1 is played on this date. */
export const EPOCH = '2026-01-01';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

const pad = (n: number) => String(n).padStart(2, '0');

/** True for a real calendar date written as YYYY-MM-DD. */
export function isIsoDate(s: string): boolean {
	if (!DATE_RE.test(s)) return false;
	const d = new Date(`${s}T00:00:00Z`);
	return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** The device's local calendar date. Daily puzzles roll over at local midnight. */
export function localDate(d: Date = new Date()): string {
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The calendar date in an IANA time zone, e.g. dateInZone('America/New_York'). */
export function dateInZone(timeZone: string, d: Date = new Date()): string {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).formatToParts(d);
	const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
	return `${get('year')}-${get('month')}-${get('day')}`;
}

export function addDays(iso: string, n: number): string {
	const d = new Date(`${iso}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

/** The Monday on or before a date. */
export function weekStart(iso: string): string {
	return addDays(iso, -((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7));
}

/** 1-based puzzle number for a date (EPOCH is #1). */
export function dayNumber(iso: string, epoch: string = EPOCH): number {
	return Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${epoch}T00:00:00Z`)) / DAY_MS) + 1;
}

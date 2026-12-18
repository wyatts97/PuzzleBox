import { expect, it } from 'vitest';
import { addDays, dateInZone, dayNumber, isIsoDate, weekStart } from './date';

it('validates ISO dates', () => {
	expect(isIsoDate('2026-02-28')).toBe(true);
	expect(isIsoDate('2026-02-30')).toBe(false);
	expect(isIsoDate('26-2-3')).toBe(false);
});

it('numbers days from the epoch', () => {
	expect(dayNumber('2026-01-01')).toBe(1);
	expect(dayNumber('2026-12-31')).toBe(365);
	expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
});

it('reads dates in a time zone', () => {
	const instant = new Date('2026-06-01T02:00:00Z');
	expect(dateInZone('UTC', instant)).toBe('2026-06-01');
	expect(dateInZone('America/Los_Angeles', instant)).toBe('2026-05-31');
});

it('finds the Monday a week starts on', () => {
	expect(weekStart('2026-12-14')).toBe('2026-12-14');
	expect(weekStart('2026-12-20')).toBe('2026-12-14');
	expect(weekStart('2027-01-01')).toBe('2026-12-28');
});

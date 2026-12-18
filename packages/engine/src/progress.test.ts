import { expect, it } from 'vitest';
import { addDays } from './date';
import { emptyProgress, KEEP_RESULTS, mergeProgress, type Progress } from './progress';

const progress = (p: Partial<Progress>): Progress => ({ ...emptyProgress(), ...p });
const won = (bucket: string) => ({ solved: true, bucket });

it('adds up days played on different devices', () => {
	const phone = progress({ history: { fiver: { '2026-03-01': won('3') } } });
	const laptop = progress({ history: { fiver: { '2026-03-02': won('4') }, pocket: { '2026-03-02': won('1:20') } } });
	expect(mergeProgress(phone, laptop).history).toEqual({
		fiver: { '2026-03-01': won('3'), '2026-03-02': won('4') },
		pocket: { '2026-03-02': won('1:20') }
	});
});

it('keeps the first result and its board when a day was played twice', () => {
	const first = progress({ history: { fiver: { '2026-03-01': { solved: false, bucket: 'X' } } }, boards: { 'fiver:2026-03-01': ['crane'] } });
	const second = progress({ history: { fiver: { '2026-03-01': won('1') } }, boards: { 'fiver:2026-03-01': ['slate'] } });
	const merged = mergeProgress(first, second);
	expect(merged.history.fiver['2026-03-01'].solved).toBe(false);
	expect(merged.boards['fiver:2026-03-01']).toEqual(['crane']);
});

it('joins Wordwheel sittings: every word found, and the best rank', () => {
	const a = progress({ history: { wordwheel: { '2026-03-01': won('Poet') } }, boards: { 'wordwheel:2026-03-01': ['gate', 'tag'] } });
	const b = progress({ history: { wordwheel: { '2026-03-01': won('Laureate') } }, boards: { 'wordwheel:2026-03-01': ['tag', 'great'] } });
	for (const merged of [mergeProgress(a, b), mergeProgress(b, a)]) {
		expect(merged.history.wordwheel['2026-03-01'].bucket).toBe('Laureate');
		expect([...(merged.boards['wordwheel:2026-03-01'] as string[])].sort()).toEqual(['gate', 'great', 'tag']);
	}
});

it('uses the name changed last', () => {
	const old = progress({ name: 'Sam', nameAt: 10 });
	const renamed = progress({ name: 'Sammy', nameAt: 20 });
	expect(mergeProgress(old, renamed).name).toBe('Sammy');
	expect(mergeProgress(renamed, old).name).toBe('Sammy');
});

it('drops the oldest results past the limit', () => {
	const days = Object.fromEntries(Array.from({ length: KEEP_RESULTS + 5 }, (_, i) => [addDays('2026-01-01', i), won('3')]));
	const kept = Object.keys(mergeProgress(progress({ history: { fiver: days } }), emptyProgress()).history.fiver);
	expect(kept).toHaveLength(KEEP_RESULTS);
	expect(kept[0]).toBe('2026-01-06');
});

it('changes nothing when merged again', () => {
	const a = progress({ name: 'Sam', nameAt: 1, history: { fiver: { '2026-03-01': won('3') } }, boards: { 'wordwheel:2026-03-01': ['gate'] } });
	const merged = mergeProgress(a, emptyProgress());
	expect(mergeProgress(merged, a)).toEqual(merged);
});

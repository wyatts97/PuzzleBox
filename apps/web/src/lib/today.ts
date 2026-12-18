import { WHEEL_RANKS } from '@puzzlebox/engine';
import { LEVELLED } from './games';
import { getHistory, getStats } from './stats';

/** How a game stands today, as its home card shows it. */
export interface Today {
	/** Has a result, so it counts toward the day's total. */
	played: boolean;
	/** Nothing left to do, so the card moves to "Done today". */
	done: boolean;
	/** Finished without solving any of it. */
	missed: boolean;
	/** The result so far, or empty before the first one. */
	label: string;
	streak: number;
}

/** Wordwheel has no end short of the top rank, so it counts as done from this one. You can always go back to it. */
const WHEEL_DONE = 'Wordsmith';
const rankIndex = (name: string) => WHEEL_RANKS.findIndex(([n]) => n === name);

function label(id: string, solved: boolean, bucket: string): string {
	if (!solved) return 'Missed';
	if (id === 'fiver') return `In ${bucket}`;
	if (id === 'foursides') return `${bucket} words`;
	if (id === 'clusters') return bucket === '0' ? 'Perfect' : `${bucket} ${bucket === '1' ? 'mistake' : 'mistakes'}`;
	return bucket;
}

export function gameToday(id: string, date: string): Today {
	const levels = LEVELLED[id];
	if (levels) {
		const days = levels.map((level) => getHistory(level)[date]).filter(Boolean);
		return {
			played: days.length > 0,
			done: days.length === levels.length,
			missed: days.length > 0 && days.every((d) => !d.solved),
			label: days.length ? `${days.filter((d) => d.solved).length} of ${levels.length} solved` : '',
			streak: Math.max(...levels.map((level) => getStats(level, date).streak))
		};
	}
	const day = getHistory(id)[date];
	return {
		played: !!day,
		done: !!day && (id !== 'wordwheel' || rankIndex(day.bucket) >= rankIndex(WHEEL_DONE)),
		missed: !!day && !day.solved,
		label: day ? label(id, day.solved, day.bucket) : '',
		streak: getStats(id, date).streak
	};
}

import { load, save } from './storage';

/**
 * One-off moves of data saved on this device when a game changes shape. Each runs once.
 * Called before any page reads its history, so the home page sees the moved data too.
 */
export function migrateLocal(): void {
	if (typeof localStorage === 'undefined') return;
	const done = load<string[]>('migrations', []);
	const run = (id: string, fn: () => void) => {
		if (done.includes(id)) return;
		try {
			fn();
		} catch {
			// Leave the old data where it is; the game still works without it.
		}
		done.push(id);
		save('migrations', done);
	};

	// Spots got easy, medium and hard; the single board it had before is today's medium.
	run('spots-levels', () => {
		const history = load<Record<string, unknown>>('history:spots', {});
		save('history:spots-medium', { ...history, ...load<Record<string, unknown>>('history:spots-medium', {}) });
		localStorage.removeItem('pb:history:spots');
		for (const key of Object.keys(localStorage)) {
			const day = /^pb:spots:(\d{4}-\d{2}-\d{2})$/.exec(key)?.[1];
			if (!day) continue;
			if (localStorage.getItem(`pb:spots-medium:${day}`) === null) localStorage.setItem(`pb:spots-medium:${day}`, localStorage.getItem(key)!);
			localStorage.removeItem(key);
		}
		const outbox = load<Record<string, { game: string; date: string }>>('outbox', {});
		for (const [key, p] of Object.entries(outbox)) {
			if (p.game !== 'spots') continue;
			delete outbox[key];
			outbox[`spots-medium:${p.date}`] = { ...p, game: 'spots-medium' };
		}
		save('outbox', outbox);
	});

	// Wordwheel's ranks went from plants to writers. Stats are grouped by rank name.
	run('wordwheel-writers', () => {
		const renamed: Record<string, string> = {
			Seedling: 'Scribbler',
			Sprout: 'Hobbyist',
			Sapling: 'Essayist',
			Bloom: 'Poet',
			Grove: 'Novelist',
			Canopy: 'Wordsmith',
			Evergreen: 'Laureate'
		};
		const history = load<Record<string, { bucket: string }>>('history:wordwheel', {});
		for (const day of Object.values(history)) day.bucket = renamed[day.bucket] ?? day.bucket;
		save('history:wordwheel', history);
	});
}

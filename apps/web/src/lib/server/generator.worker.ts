import { parentPort } from 'node:worker_threads';
import { restFrom } from '@puzzlebox/engine';
import { BUILDERS } from './builders';
import type { Job, Reply } from './generator';

/** Makes puzzles in a thread of their own. generator.ts starts it and sends it work. */
parentPort!.on('message', ({ id, job }: { id: number; job: Job }) => {
	const reply = (r: Reply) => parentPort!.postMessage(r);
	try {
		const game = BUILDERS[job.game];
		const built =
			job.type === 'build' ? game.build(job.date, job.secret, restFrom(job.past, job.number)) : (game.refresh?.(job.stored, job.date) ?? null);
		reply({ id, built });
	} catch (err) {
		reply({ id, error: err instanceof Error ? (err.stack ?? err.message) : String(err) });
	}
});

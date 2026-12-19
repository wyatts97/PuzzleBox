import { Worker } from 'node:worker_threads';
import type { Built } from './builders';

/**
 * Making a puzzle can take seconds of solid work, which would leave the server unable to answer anyone.
 * So it happens in a worker thread, started when there's something to make and stopped when there isn't,
 * which also gives back the memory its word lists take.
 */
export type Job =
	/** `past` is what each earlier puzzle of this game used, by puzzle number. */
	| { type: 'build'; game: string; date: string; number: number; secret: string; past: (readonly [key: string, number: number])[] }
	| { type: 'refresh'; game: string; date: string; stored: { public: unknown; solution: unknown } };

export type Reply = { id: number; built: Built | null } | { id: number; error: string };

interface Waiting {
	resolve(built: Built | null): void;
	reject(err: Error): void;
}

const IDLE_MS = 60_000;

let worker: Promise<Worker> | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;
let lastId = 0;
const waiting = new Map<number, Waiting>();

async function start(): Promise<Worker> {
	const { default: code } = await import('./generator.worker.ts?thread');
	const w = new Worker(code, { eval: true });
	w.on('message', (reply: Reply) => {
		const job = waiting.get(reply.id);
		waiting.delete(reply.id);
		if (!waiting.size) stopSoon();
		if ('error' in reply) job?.reject(new Error(reply.error));
		else job?.resolve(reply.built);
	});
	// Only if the thread itself breaks (out of memory, say): the next job starts a new one.
	const gone = (err: Error) => {
		worker = null;
		for (const job of waiting.values()) job.reject(err);
		waiting.clear();
	};
	w.on('error', gone);
	w.unref();
	return w;
}

function stopSoon(): void {
	clearTimeout(idle);
	idle = setTimeout(() => {
		const old = worker;
		worker = null;
		void old?.then((w) => w.terminate());
	}, IDLE_MS);
	(idle as unknown as { unref?: () => void }).unref?.();
}

async function run(job: Job): Promise<Built | null> {
	clearTimeout(idle);
	const id = ++lastId;
	const done = new Promise<Built | null>((resolve, reject) => waiting.set(id, { resolve, reject }));
	try {
		worker ??= start();
		(await worker).postMessage({ id, job });
	} catch (err) {
		waiting.delete(id);
		worker = null;
		throw err;
	}
	return done;
}

export const buildPuzzle = async (job: Omit<Extract<Job, { type: 'build' }>, 'type'>): Promise<Built> => (await run({ type: 'build', ...job }))!;

/** The stored puzzle with its words or clues brought up to date, or null if this game has none to update. */
export const refreshPuzzle = (job: Omit<Extract<Job, { type: 'refresh' }>, 'type'>): Promise<Built | null> => run({ type: 'refresh', ...job });

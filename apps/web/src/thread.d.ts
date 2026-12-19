/** A file and everything it imports, as one script to run in a worker thread (see vite.config.ts). */
declare module '*?thread' {
	const code: string;
	export default code;
}

/** The little of Node's own types the app uses, so it doesn't need @types/node. */
declare module 'node:worker_threads' {
	export class Worker {
		constructor(code: string, options: { eval: true });
		on(event: 'message', listener: (message: any) => void): this;
		on(event: 'error', listener: (err: Error) => void): this;
		postMessage(message: unknown): void;
		terminate(): Promise<number>;
		unref(): void;
	}
	export const parentPort: {
		on(event: 'message', listener: (message: any) => void): void;
		postMessage(message: unknown): void;
	} | null;
}

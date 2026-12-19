const PREFIX = 'pb:';

export function load<T>(key: string, fallback: T): T {
	if (typeof localStorage === 'undefined') return fallback;
	try {
		const raw = localStorage.getItem(PREFIX + key);
		return raw === null ? fallback : (JSON.parse(raw) as T);
	} catch {
		return fallback;
	}
}

let frozen = false;

/** Stops all saving until the page reloads, so the game on screen can't write over progress that just arrived. */
export function freeze(): void {
	frozen = true;
}

export function save(key: string, value: unknown): void {
	if (frozen) return;
	try {
		localStorage.setItem(PREFIX + key, JSON.stringify(value));
	} catch {
		// storage full or disabled: progress just won't persist
	}
}

export function drop(key: string): void {
	if (!frozen) localStorage.removeItem(PREFIX + key);
}

/** Everything saved under keys that start with `start`, by the rest of the key. */
export function loadAll<T>(start: string): Record<string, T> {
	const out: Record<string, T> = {};
	for (const key of Object.keys(localStorage)) {
		if (!key.startsWith(PREFIX + start)) continue;
		const value = load<T | null>(key.slice(PREFIX.length), null);
		if (value !== null) out[key.slice(PREFIX.length + start.length)] = value;
	}
	return out;
}

export function clearAll(keep: readonly string[] = []): void {
	for (const key of Object.keys(localStorage)) {
		if (key.startsWith(PREFIX) && !keep.includes(key.slice(PREFIX.length))) localStorage.removeItem(key);
	}
}

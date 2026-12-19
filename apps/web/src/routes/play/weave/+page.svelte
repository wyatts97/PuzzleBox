<script lang="ts">
	import { onMount } from 'svelte';
	import {
		formatTime,
		shareWeave,
		unsealWord,
		weaveBucket,
		weaveNeighbours,
		wheelHash,
		WEAVE_BUCKETS,
		WEAVE_COLS,
		WEAVE_MIN_WORD,
		WEAVE_PER_HINT,
		WEAVE_ROWS,
		type WeavePublic,
		type WeaveSolution
	} from '@puzzlebox/engine';
	import Clock from '#lib/components/Clock.svelte';
	import Leaderboard from '#lib/components/Leaderboard.svelte';
	import LoadError from '#lib/components/LoadError.svelte';
	import Paused from '#lib/components/Paused.svelte';
	import Stats from '#lib/components/Stats.svelte';
	import { fetchPuzzle, type BoardRow } from '#lib/api.ts';
	import { playDay } from '#lib/day.ts';
	import { shareText } from '#lib/share.ts';
	import { sheet, sheetOpen } from '#lib/sheet.ts';
	import { recordResult } from '#lib/stats.ts';
	import { load, save } from '#lib/storage.ts';
	import { submitResult } from '#lib/sync.ts';

	type Puzzle = WeavePublic & { date: string; number: number };
	type Answer = Pick<WeaveSolution, 'title' | 'words' | 'paths'>;

	interface Saved {
		/** Theme words found, in order. */
		found: string[];
		/** Ordinary words found, which earn hints. */
		extras: string[];
		hints: number;
		/** The theme word the last hint points at, until it's found. */
		hinted: string;
		seconds: number;
		done: boolean;
	}

	const { archived } = playDay();
	let puzzle = $state<Puzzle | null>(null);
	let answer = $state<Answer>({ title: '', words: [], paths: [] });
	let s = $state<Saved>({ found: [], extras: [], hints: 0, hinted: '', seconds: 0, done: false });
	let trace = $state<number[]>([]);
	let loadError = $state(false);
	let toast = $state('');
	let note = $state<{ text: string; bad: boolean } | null>(null);
	let showResult = $state(false);
	/** Stops the clock and hides the board. */
	let paused = $state(false);
	let boardEl = $state<HTMLElement | null>(null);

	const bonus = $derived(new Set(puzzle?.extras ?? []));
	const pathOf = (word: string) => answer.paths[answer.words.indexOf(word)] ?? [];
	/** Cell -> "thread" for the spanning word, "theme" for the rest. */
	const owner = $derived.by(() => {
		const m = new Map<number, 'thread' | 'theme'>();
		for (const w of s.found) for (const c of pathOf(w)) m.set(c, w === answer.words[0] ? 'thread' : 'theme');
		return m;
	});
	const hintCells = $derived(new Set(s.hinted ? pathOf(s.hinted) : []));
	const spelled = $derived(trace.map((c) => puzzle?.letters[c] ?? '').join(''));
	const earned = $derived(Math.floor(s.extras.length / WEAVE_PER_HINT) - s.hints);
	const towards = $derived(s.extras.length % WEAVE_PER_HINT);

	onMount(() => {
		void start();

		// The clock runs only while the puzzle is on screen and nothing covers it.
		const tick = setInterval(() => {
			if (!puzzle || s.done || paused || document.hidden || sheetOpen()) return;
			s.seconds++;
			if (s.seconds % 5 === 0) persist();
		}, 1000);
		const onHide = () => persist();
		document.addEventListener('visibilitychange', onHide);
		return () => {
			clearInterval(tick);
			document.removeEventListener('visibilitychange', onHide);
			persist();
		};
	});

	async function start() {
		const { date } = playDay();
		try {
			const p = await fetchPuzzle<Puzzle>('weave', date);
			answer = JSON.parse(unsealWord(p.sealed, p.date));
			const saved = load<Partial<Saved>>(`weave:${p.date}`, {});
			// Progress from a different board (the server's puzzle was replaced) can't be carried over.
			if ((saved.found ?? []).every((w) => answer.words.includes(w))) s = { ...s, ...saved };
			puzzle = p;
			loadError = false;
			if (s.done) showResult = true;
		} catch {
			loadError = true;
		}
	}

	function persist() {
		if (puzzle) save(`weave:${puzzle.date}`, s);
	}

	function flash(text: string, ms = 1800) {
		toast = text;
		setTimeout(() => {
			if (toast === text) toast = '';
		}, ms);
	}

	let noteTimer: ReturnType<typeof setTimeout> | undefined;
	function say(text: string, bad = false) {
		clearTimeout(noteTimer);
		note = { text, bad };
		noteTimer = setTimeout(() => (note = null), 1800);
	}

	// ---- tracing: drag through letters, or tap them one by one ----

	let drag: { id: number; x: number; y: number; moved: boolean; started: boolean } | null = null;

	/** Adds a letter if it touches the last one. Going back to an earlier letter undoes to there. */
	function extend(cell: number): boolean {
		const at = trace.indexOf(cell);
		if (at >= 0) {
			trace = trace.slice(0, at + 1);
			return true;
		}
		if (trace.length && !weaveNeighbours(trace[trace.length - 1]).includes(cell)) return false;
		trace = [...trace, cell];
		return true;
	}

	function tap(cell: number) {
		if (!puzzle || s.done) return;
		note = null;
		if (trace.length > 1 && cell === trace[trace.length - 1]) return submit();
		if (trace.length === 1 && cell === trace[0]) trace = [];
		else if (!extend(cell)) trace = [cell];
	}

	/** The cell under a point, if it's near the middle: corners are left for diagonal moves. */
	function cellAt(x: number, y: number): number {
		const b = boardEl!.getBoundingClientRect();
		const cx = ((x - b.left) / b.width) * WEAVE_COLS;
		const cy = ((y - b.top) / b.height) * WEAVE_ROWS;
		const c = Math.floor(cx);
		const r = Math.floor(cy);
		if (c < 0 || r < 0 || c >= WEAVE_COLS || r >= WEAVE_ROWS) return -1;
		return Math.hypot(cx - c - 0.5, cy - r - 0.5) <= 0.42 ? r * WEAVE_COLS + c : -1;
	}

	function pointerDown(e: PointerEvent) {
		if (!puzzle || s.done || drag || e.button) return;
		drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, started: false };
		try {
			boardEl?.setPointerCapture(e.pointerId);
		} catch {
			// the pointer already went away
		}
	}

	function pointerMove(e: PointerEvent) {
		if (!drag || e.pointerId !== drag.id) return;
		if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
		if (!drag.moved) {
			drag.moved = true;
			const from = cellAt(drag.x, drag.y);
			trace = from >= 0 ? [from] : [];
			note = null;
		}
		// Quick swipes report far-apart points, so walk the line between them.
		const steps = Math.max(1, Math.ceil(Math.hypot(e.clientX - drag.x, e.clientY - drag.y) / 8));
		for (let i = 1; i <= steps; i++) {
			const cell = cellAt(drag.x + ((e.clientX - drag.x) * i) / steps, drag.y + ((e.clientY - drag.y) * i) / steps);
			if (cell >= 0 && cell !== trace[trace.length - 1]) extend(cell);
		}
		drag.x = e.clientX;
		drag.y = e.clientY;
	}

	function pointerUp(e: PointerEvent) {
		if (!drag || e.pointerId !== drag.id) return;
		const { moved, x, y } = drag;
		drag = null;
		if (moved) {
			if (trace.length > 1) submit();
			return;
		}
		const b = boardEl!.getBoundingClientRect();
		const c = Math.floor(((x - b.left) / b.width) * WEAVE_COLS);
		const r = Math.floor(((y - b.top) / b.height) * WEAVE_ROWS);
		if (c >= 0 && r >= 0 && c < WEAVE_COLS && r < WEAVE_ROWS) tap(r * WEAVE_COLS + c);
	}

	function pointerCancel() {
		drag = null;
		trace = [];
	}

	// ---- words ----

	function submit() {
		if (!puzzle) return;
		const word = spelled;
		trace = [];
		if (answer.words.includes(word)) {
			if (s.found.includes(word)) return say('Already found');
			s.found = [...s.found, word];
			if (s.hinted === word) s.hinted = '';
			if (s.found.length === answer.words.length) return finish();
			persist();
			return say(word === answer.words[0] ? 'You found the thread' : 'Theme word');
		}
		if (word.length < WEAVE_MIN_WORD) return say('Too short', true);
		if (s.extras.includes(word)) return say('Already found');
		if (!bonus.has(wheelHash(word, puzzle.date))) return say('Not in word list', true);
		s.extras = [...s.extras, word];
		persist();
		say(s.extras.length % WEAVE_PER_HINT ? 'Not a theme word, but it counts towards a hint' : 'Hint ready');
	}

	function hint() {
		if (!puzzle || earned < 1 || s.hinted || s.done) return;
		// The thread gives the theme away, so it's the last thing a hint shows.
		const next = [...answer.words.slice(1), answer.words[0]].find((w) => !s.found.includes(w));
		if (!next) return;
		s.hinted = next;
		s.hints++;
		persist();
		say('One word’s letters are outlined');
	}

	function finish() {
		if (!puzzle) return;
		s.done = true;
		persist();
		recordResult('weave', puzzle.date, { solved: true, bucket: weaveBucket(s.seconds) }, archived);
		if (!archived) submitResult('weave', puzzle.date, { found: s.found, hints: s.hints, seconds: s.seconds });
		say(`Solved in ${formatTime(s.seconds)}`);
		setTimeout(() => (showResult = true), 1700);
	}

	async function share() {
		if (!puzzle) return;
		const msg = await shareText(shareWeave(puzzle.number, puzzle.clue, puzzle.count, s.hints, s.seconds));
		if (msg) flash(msg);
	}

	const points = (path: number[]) => path.map((c) => `${(c % WEAVE_COLS) + 0.5},${Math.floor(c / WEAVE_COLS) + 0.5}`).join(' ');
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape' && !showResult) trace = [];
	}}
/>
<svelte:head><title>Weave · Puzzlebox</title></svelte:head>

{#snippet boardTime(r: BoardRow)}
	<span>{formatTime(r.seconds ?? 0)}{r.helped ? ' · hints' : ''}</span>
{/snippet}

<div class="game">
	<div class="title">
		<h1>Weave</h1>
		{#if puzzle}
			<span>#{puzzle.number}</span>
			<Clock seconds={s.seconds} done={s.done} bind:paused />
		{/if}
	</div>

	{#if loadError}
		<LoadError retry={start} />
	{:else if puzzle && paused}
		<Paused resume={() => (paused = false)} />
	{:else if puzzle}
		<div class="clue box">
			<span class="mono">{archived ? 'Theme' : 'Today’s theme'}</span>
			<strong>{puzzle.clue}</strong>
		</div>

		<p class="line" class:bad={note?.bad && !trace.length} aria-live="polite">
			{#if trace.length}<b>{spelled}</b>{:else if note}{note.text}{:else}{s.found.length} of {puzzle.count} words{/if}
		</p>

		<div
			class="board"
			role="group"
			aria-label="Letter grid"
			bind:this={boardEl}
			onpointerdown={pointerDown}
			onpointermove={pointerMove}
			onpointerup={pointerUp}
			onpointercancel={pointerCancel}
		>
			<svg viewBox="0 0 {WEAVE_COLS} {WEAVE_ROWS}" aria-hidden="true">
				{#each s.found as w (w)}<polyline class={w === answer.words[0] ? 'thread' : 'theme'} points={points(pathOf(w))} />{/each}
				{#if trace.length > 1}<polyline class="trace" points={points(trace)} />{/if}
			</svg>
			{#each puzzle.letters.split('') as letter, i (i)}
				<button
					class="cell {owner.get(i) ?? ''}"
					class:tracing={trace.includes(i)}
					class:last={trace.length > 0 && trace[trace.length - 1] === i}
					class:hinted={hintCells.has(i)}
					aria-label="{letter.toUpperCase()}, row {Math.floor(i / WEAVE_COLS) + 1}, column {(i % WEAVE_COLS) + 1}{owner.has(i)
						? ', found'
						: ''}{hintCells.has(i) ? ', hint' : ''}"
					aria-pressed={trace.includes(i)}
					onclick={(e) => e.detail === 0 && tap(i)}
				>
					<span>{letter}</span>
				</button>
			{/each}
		</div>

		{#if s.done}
			{#if !showResult}<button class="btn primary see" onclick={() => (showResult = true)}>See results</button>{/if}
		{:else}
			<div class="actions">
				<button class="btn hint" class:primary={earned > 0 && !s.hinted} disabled={earned < 1 || !!s.hinted} onclick={hint}>
					Hint{earned > 1 ? ` (${earned})` : ''}
				</button>
				<span class="progress" role="img" aria-label="{towards} of {WEAVE_PER_HINT} words towards the next hint">
					{#each Array(WEAVE_PER_HINT) as _, i (i)}<i class:on={i < towards}></i>{/each}
				</span>
				<span class="hint-text">Other words earn hints: {WEAVE_PER_HINT} each</span>
			</div>
		{/if}

		{#if s.found.length}
			<ul class="found" aria-label="Words found">
				{#each s.found as w (w)}<li class:thread={w === answer.words[0]}>{w}</li>{/each}
			</ul>
		{/if}
	{/if}
</div>

{#if toast}<div class="toast" role="status">{toast}</div>{/if}

{#if showResult && puzzle}
	<div class="sheet-backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && (showResult = false)}>
		<div class="sheet" role="dialog" aria-modal="true" aria-label="Results" tabindex="-1" use:sheet={() => (showResult = false)}>
			<h2>Solved.</h2>
			<p class="muted">
				{answer.title} in <strong class="time">{formatTime(s.seconds)}</strong>, {s.hints === 0
					? 'no hints'
					: s.hints === 1
						? '1 hint'
						: `${s.hints} hints`}
			</p>
			<Stats game="weave" buckets={WEAVE_BUCKETS} highlight={weaveBucket(s.seconds)} winLabel="Solved %" />
			<Leaderboard game="weave" date={puzzle.date} value={boardTime} />
			<div class="sheet-actions">
				<button class="btn accent" onclick={share}>Share</button>
				<button class="btn" onclick={() => (showResult = false)}>Close</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.game {
		display: grid;
		gap: 0.8rem;
		justify-items: center;
	}
	.title {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.title h1 {
		margin: 0;
		font-size: 1.5rem;
	}
	.title span {
		font-family: var(--font-mono);
		font-size: 0.8rem;
		color: var(--muted);
	}
	.clue {
		--w: min(88vw, 21rem);
		width: var(--w);
		padding: 0.55rem 0.8rem;
		display: grid;
		gap: 0.1rem;
		text-align: center;
	}
	.clue .mono {
		font-size: 0.7rem;
		letter-spacing: 0.04em;
		text-transform: var(--caps);
		color: var(--muted);
	}
	.clue strong {
		font-family: var(--font-display);
		font-size: 1.05rem;
		line-height: 1.2;
	}
	.line {
		margin: 0;
		height: 1.9rem;
		font-size: 0.9rem;
		line-height: 1.9rem;
		color: var(--muted);
	}
	.line.bad {
		color: var(--accent-text);
	}
	.line b {
		font-family: var(--font-display);
		font-size: 1.25rem;
		line-height: 1;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--text);
	}
	.board {
		position: relative;
		width: min(88vw, 21rem);
		display: grid;
		grid-template-columns: repeat(6, 1fr);
		/* Dragging traces letters instead of scrolling the page. */
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
	polyline {
		fill: none;
		stroke-width: 0.2;
		stroke-linejoin: var(--thread-join);
	}
	polyline.theme {
		stroke: var(--solid);
	}
	polyline.thread {
		stroke: var(--accent);
	}
	polyline.trace {
		stroke: var(--muted);
	}
	.cell {
		position: relative;
		aspect-ratio: 1;
		padding: 0;
		display: grid;
		place-items: center;
		border: 0;
		background: none;
		touch-action: none;
	}
	.cell span {
		border-radius: var(--r-m);
		width: 78%;
		aspect-ratio: 1;
		display: grid;
		place-items: center;
		border: 1.5px solid transparent;
		font-family: var(--font-display);
		font-size: 1.25rem;
		font-weight: 700;
		text-transform: uppercase;
	}
	.cell.theme span {
		background: var(--solid);
		color: var(--solid-text);
	}
	.cell.thread span {
		background: var(--accent);
		color: #fff;
	}
	.cell.hinted span {
		border: 2px dashed var(--accent-text);
	}
	.cell.tracing span {
		background: var(--surface);
		border: 1.5px solid var(--outline);
		color: var(--text);
	}
	.cell.last span {
		box-shadow: var(--sh-last);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0.5rem 0.75rem;
	}
	.btn:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.progress {
		display: flex;
		gap: 0.25rem;
	}
	.progress i {
		border-radius: var(--r-round);
		width: 0.75rem;
		height: 0.75rem;
		border: 1.5px solid var(--rule);
	}
	.progress i.on {
		background: var(--solid);
		border-color: var(--solid);
	}
	.hint-text {
		font-size: 0.8rem;
		color: var(--muted);
	}
	.found {
		list-style: none;
		margin: 0;
		padding: 0;
		max-width: 21rem;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.35rem;
	}
	.found li {
		border-radius: var(--r-pill);
		padding: 0.15rem 0.5rem;
		font-family: var(--font-mono);
		font-size: 0.75rem;
		font-weight: 600;
		text-transform: uppercase;
		background: var(--solid);
		color: var(--solid-text);
	}
	.found li.thread {
		background: var(--accent);
		color: #fff;
	}
	.sheet h2 {
		margin: 0;
	}
	.muted {
		color: var(--muted);
		margin: 0.25rem 0 0;
	}
	.time {
		font-family: var(--font-mono);
		color: var(--text);
	}
	.sheet-actions {
		display: flex;
		gap: 0.75rem;
		justify-content: center;
		margin-top: 1.25rem;
	}
</style>

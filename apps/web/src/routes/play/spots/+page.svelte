<script lang="ts">
	import { onMount } from 'svelte';
	import {
		formatTime,
		localDate,
		regionStates,
		ruleLabel,
		ruleText,
		shareSpots,
		SPOTS_BUCKETS,
		spotsBucket,
		spotsValues,
		type SpotsPlacement,
		type SpotsPublic
	} from '@puzzlebox/engine';
	import Domino from '#lib/components/Domino.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Leaderboard from '#lib/components/Leaderboard.svelte';
	import Stats from '#lib/components/Stats.svelte';
	import { fetchPuzzle, prefetchTomorrow, type BoardRow } from '#lib/api.ts';
	import { shareText } from '#lib/share.ts';
	import { recordResult } from '#lib/stats.ts';
	import { load, save } from '#lib/storage.ts';
	import { submitResult } from '#lib/sync.ts';

	type Puzzle = SpotsPublic & { date: string; number: number };

	/**
	 * Turns, a quarter at a time: 0 across (first half left), 1 down (first half on top),
	 * 2 across (first half right), 3 down (first half below).
	 */
	type Turn = 0 | 1 | 2 | 3;

	interface Saved {
		/** Indexed like the puzzle's dominoes; null while in the tray. */
		placed: Array<SpotsPlacement | null>;
		turns: Turn[];
		seconds: number;
		done: boolean;
	}

	let puzzle = $state<Puzzle | null>(null);
	let s = $state<Saved>({ placed: [], turns: [], seconds: 0, done: false });
	let picked = $state<number | null>(null);
	let loadError = $state('');
	let toast = $state('');
	let note = $state<{ text: string; id: number } | null>(null);
	let showResult = $state(false);
	let showRules = $state(false);

	const W = $derived(puzzle?.width ?? 1);
	const present = $derived(new Set(puzzle?.cells ?? []));
	const regionOf = $derived.by(() => {
		const m = new Map<number, number>();
		puzzle?.regions.forEach((r, i) => r.cells.forEach((c) => m.set(c, i)));
		return m;
	});
	/** Region colours: neighbouring regions never share one. */
	const colourOf = $derived.by(() => {
		const out: number[] = [];
		if (!puzzle) return out;
		puzzle.regions.forEach((r, i) => {
			const taken = new Set<number>();
			for (const c of r.cells)
				for (const n of [c - 1, c + 1, c - W, c + W]) {
					const j = regionOf.get(n);
					if (j !== undefined && j < i && adjacent(c, n)) taken.add(out[j]);
				}
			let k = 0;
			while (taken.has(k)) k++;
			out[i] = k % 6;
		});
		return out;
	});
	const values = $derived(puzzle ? spotsValues(puzzle, s.placed) : new Map<number, number>());
	const states = $derived(puzzle ? regionStates(puzzle, values) : []);
	const occupied = $derived.by(() => {
		const m = new Map<number, number>();
		s.placed.forEach((p, d) => {
			if (!p) return;
			m.set(p.a, d);
			m.set(p.b, d);
		});
		return m;
	});
	const tray = $derived(puzzle ? puzzle.dominoes.map((_, d) => d).filter((d) => !s.placed[d]) : []);

	const adjacent = (a: number, b: number) => (Math.abs(a - b) === 1 && Math.floor(a / W) === Math.floor(b / W)) || Math.abs(a - b) === W;
	const rc = (c: number) => [Math.floor(c / W), c % W] as const;

	onMount(() => {
		const date = localDate();
		(async () => {
			try {
				const p = await fetchPuzzle<Puzzle>('spots', date);
				const saved = load<Partial<Saved>>(`spots:${p.date}`, {});
				s = {
					placed: saved.placed?.length === p.dominoes.length ? saved.placed : p.dominoes.map(() => null),
					turns: saved.turns?.length === p.dominoes.length ? saved.turns : p.dominoes.map(() => 0 as Turn),
					seconds: saved.seconds ?? 0,
					done: saved.done ?? false
				};
				puzzle = p;
				if (s.done) showResult = true;
				prefetchTomorrow('spots', date);
			} catch {
				loadError = 'Couldn’t load today’s puzzle. Check your connection and try again.';
			}
		})();

		// The clock runs only while the puzzle is on screen.
		const tick = setInterval(() => {
			if (!puzzle || s.done || document.hidden || showResult) return;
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

	function persist() {
		if (puzzle) save(`spots:${puzzle.date}`, s);
	}

	function flash(text: string, ms = 1600) {
		toast = text;
		setTimeout(() => {
			if (toast === text) toast = '';
		}, ms);
	}

	let noteId = 0;
	function say(text: string, ms = 1800) {
		const id = ++noteId;
		note = { text, id };
		setTimeout(() => {
			if (note?.id === id) note = null;
		}, ms);
	}

	// ---- moving dominoes ----

	function pickUp(d: number) {
		if (s.done) return;
		// Tapping the domino you're holding turns it.
		if (picked === d) return turn();
		picked = d;
	}

	function turn() {
		if (picked === null || s.done) return;
		s.turns[picked] = ((s.turns[picked] + 1) % 4) as Turn;
		persist();
	}

	/** Tapped square: lift the domino there, or put the held one down with its first-drawn half here. */
	function tapCell(c: number) {
		if (!puzzle || s.done) return;
		const there = occupied.get(c);
		if (there !== undefined) {
			s.placed[there] = null;
			picked = there;
			persist();
			return;
		}
		if (picked === null) return say('Pick a domino first');
		const t = s.turns[picked];
		const across = t % 2 === 0;
		const step = across ? 1 : W;
		// Try the tapped square as the left/top half, then as the right/bottom half.
		for (const [lead, other] of [
			[c, c + step],
			[c - step, c]
		]) {
			if (!present.has(lead) || !present.has(other) || occupied.has(lead) || occupied.has(other) || !adjacent(lead, other)) continue;
			const firstLeads = t === 0 || t === 1;
			s.placed[picked] = firstLeads ? { a: lead, b: other } : { a: other, b: lead };
			picked = null;
			afterChange();
			return;
		}
		say('It doesn’t fit there');
	}

	function reset() {
		if (!puzzle || s.done) return;
		s.placed = s.placed.map(() => null);
		picked = null;
		persist();
	}

	function afterChange() {
		persist();
		if (!puzzle || s.placed.some((p) => !p)) return;
		if (states.every((st) => st === 'ok')) finish();
		else say('Not quite. Check the red rules.');
	}

	function onKeydown(e: KeyboardEvent) {
		if (!puzzle || e.ctrlKey || e.metaKey || e.altKey || showResult) return;
		if (e.key === 'r' || e.key === 'R' || e.key === ' ') turn();
		else if (e.key === 'Escape') picked = null;
		else return;
		e.preventDefault();
	}

	// ---- finish ----

	function finish() {
		if (!puzzle) return;
		s.done = true;
		persist();
		recordResult('spots', puzzle.date, { solved: true, bucket: spotsBucket(s.seconds) });
		submitResult('spots', puzzle.date, { placements: s.placed, seconds: s.seconds });
		say(`Solved in ${formatTime(s.seconds)}`);
		setTimeout(() => (showResult = true), 1400);
	}

	async function share() {
		if (!puzzle) return;
		const msg = await shareText(shareSpots(puzzle.number, s.seconds));
		if (msg) flash(msg);
	}

	// ---- drawing ----

	/** Thick edges where a square meets another region or the board's edge. */
	function edges(c: number): string {
		const mine = regionOf.get(c);
		const out: string[] = [];
		const sides: Array<[string, number, boolean]> = [
			['t', c - W, c >= W],
			['r', c + 1, c % W < W - 1],
			['b', c + W, true],
			['l', c - 1, c % W > 0]
		];
		for (const [side, n, inside] of sides) if (!inside || !present.has(n) || regionOf.get(n) !== mine) out.push(`e${side}`);
		return out.join(' ');
	}

	/** Grid placement of a domino: its top-left square and which way it lies. */
	function spanOf(p: SpotsPlacement) {
		const lead = Math.min(p.a, p.b);
		const [r, c] = rc(lead);
		const across = Math.abs(p.a - p.b) === 1;
		return { r, c, across, flipped: p.a !== lead };
	}
</script>

{#snippet boardTime(r: BoardRow)}
	<span>{formatTime(r.seconds ?? 0)}</span>
{/snippet}

<svelte:window onkeydown={onKeydown} />
<svelte:head><title>Spots · Puzzlebox</title></svelte:head>

<div class="game">
	<div class="bar">
		<div class="title">
			<h1>Spots</h1>
			{#if puzzle}<span>#{puzzle.number}</span>{/if}
		</div>
		{#if puzzle}
			<span class="clock mono" aria-label="Time">{formatTime(s.seconds)}</span>
			<button class="square" aria-label="Clear the board" disabled={s.done} onclick={reset}><Icon name="reset" size="1.3rem" /></button>
		{/if}
	</div>

	{#if loadError}
		<p class="error">{loadError}</p>
	{:else if puzzle}
		<div
			class="board"
			style="--cols: {puzzle.width}; --rows: {puzzle.height}"
			role="grid"
			aria-label="Board, {puzzle.cells.length} squares"
		>
			{#each puzzle.cells as c (c)}
				{@const ri = regionOf.get(c)}
				<button
					class="cell {edges(c)}"
					class:ruled={ri !== undefined}
					style="grid-area: {rc(c)[0] + 1} / {rc(c)[1] + 1}; {ri !== undefined ? `--fill: var(--r${colourOf[ri]})` : ''}"
					role="gridcell"
					aria-label={ri !== undefined ? ruleText(puzzle.regions[ri].rule) : 'No rule'}
					onclick={() => tapCell(c)}
				></button>
			{/each}

			{#each s.placed as p, d (d)}
				{#if p}
					{@const sp = spanOf(p)}
					{@const [x, y] = puzzle.dominoes[d]}
					<button
						class="placed"
						class:done={s.done}
						style="grid-area: {sp.r + 1} / {sp.c + 1} / span {sp.across ? 1 : 2} / span {sp.across ? 2 : 1}"
						aria-label="Domino {x} and {y}. Tap to pick it up."
						onclick={() => tapCell(p.a)}
					>
						<Domino a={sp.flipped ? y : x} b={sp.flipped ? x : y} vertical={!sp.across} />
					</button>
				{/if}
			{/each}

			{#each puzzle.regions as r, i (i)}
				{@const [lr, lc] = rc(r.cells[0])}
				<span class="tag mono {states[i]}" style="grid-area: {lr + 1} / {lc + 1}" aria-hidden="true">
					{#if states[i] === 'ok'}<Icon name="check" size="0.8em" />{/if}{ruleLabel(r.rule)}
				</span>
			{/each}
		</div>

		<div class="note-slot" aria-live="polite">
			{#if note}{#key note.id}<span class="note">{note.text}</span>{/key}{/if}
		</div>

		{#if !s.done}
			<div class="tray" aria-label="Dominoes to place">
				{#each tray as d (d)}
					{@const [x, y] = puzzle.dominoes[d]}
					{@const t = s.turns[d]}
					<button
						class="piece"
						class:held={picked === d}
						class:down={t % 2 === 1}
						aria-pressed={picked === d}
						aria-label="Domino {x} and {y}{picked === d ? ', held. Tap again to turn it.' : ''}"
						onclick={() => pickUp(d)}
					>
						<Domino a={t >= 2 ? y : x} b={t >= 2 ? x : y} vertical={t % 2 === 1} />
					</button>
				{:else}
					<p class="muted">All dominoes are down.</p>
				{/each}
			</div>
			<div class="tools">
				<button class="tool" disabled={picked === null} onclick={turn}><Icon name="rotate" size={20} /><span>Turn</span></button>
				<button class="tool" onclick={() => (showRules = !showRules)} aria-expanded={showRules}><span>Rules list</span></button>
			</div>
			{#if showRules}
				<ul class="rules box">
					{#each puzzle.regions as r, i (i)}
						<li class={states[i]}>
							<span class="swatch" style="--fill: var(--r{colourOf[i]})"></span>
							<span class="mono">{ruleLabel(r.rule)}</span>
							{ruleText(r.rule)}
						</li>
					{/each}
				</ul>
			{/if}
		{:else}
			<button class="btn primary" onclick={() => (showResult = true)}>See results</button>
		{/if}
	{/if}
</div>

{#if toast}<div class="toast" role="status">{toast}</div>{/if}

{#if showResult && puzzle}
	<div class="sheet-backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && (showResult = false)}>
		<div class="sheet" role="dialog" aria-modal="true" aria-label="Results">
			<h2>Solved.</h2>
			<p class="muted">Your time: <strong class="time">{formatTime(s.seconds)}</strong></p>
			<Stats game="spots" buckets={SPOTS_BUCKETS} highlight={spotsBucket(s.seconds)} winLabel="Solved %" />
			<Leaderboard game="spots" date={puzzle.date} value={boardTime} />
			<div class="sheet-actions">
				<button class="btn accent" onclick={share}>Share</button>
				<button class="btn" onclick={() => (showResult = false)}>Close</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.game {
		/* Region tints: quiet in both themes so the dominoes stand out. */
		--r0: light-dark(#f1d3cb, #4a2924);
		--r1: light-dark(#d5e2cb, #2b3a25);
		--r2: light-dark(#d3daec, #252c42);
		--r3: light-dark(#efe0b8, #41371d);
		--r4: light-dark(#e2d2e8, #3a293f);
		--r5: light-dark(#cde5e3, #213937);
		display: grid;
		gap: 0.8rem;
		justify-items: center;
	}
	.bar {
		width: min(100%, 24rem);
		display: grid;
		grid-template-columns: 1fr auto auto;
		align-items: center;
		gap: 0.75rem;
	}
	.title {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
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
	.clock {
		font-size: 1rem;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.square {
		width: 2.6rem;
		height: 2.6rem;
		display: grid;
		place-items: center;
		padding: 0;
		border: 1.5px solid var(--line);
		background: var(--surface);
		box-shadow: 3px 3px 0 var(--shadow);
		color: var(--text);
	}
	.square:disabled {
		opacity: 0.4;
		box-shadow: none;
	}
	.board {
		--cell: min(calc(92vw / var(--cols)), calc(23rem / var(--cols)), 4rem);
		display: grid;
		grid-template-columns: repeat(var(--cols), var(--cell));
		grid-template-rows: repeat(var(--rows), var(--cell));
		margin: 0.4rem 0;
	}
	.cell {
		padding: 0;
		margin: 0;
		border: 1px dashed color-mix(in srgb, var(--line) 35%, transparent);
		background: var(--fill, var(--surface));
	}
	.cell:not(.ruled) {
		background: repeating-linear-gradient(-45deg, var(--surface) 0 6px, color-mix(in srgb, var(--text) 5%, var(--surface)) 6px 7px);
	}
	.cell.et {
		border-top: 2px solid var(--line);
	}
	.cell.er {
		border-right: 2px solid var(--line);
	}
	.cell.eb {
		border-bottom: 2px solid var(--line);
	}
	.cell.el {
		border-left: 2px solid var(--line);
	}
	.placed {
		z-index: 1;
		padding: 4%;
		margin: 0;
		border: 0;
		background: none;
		min-width: 0;
		min-height: 0;
	}
	.placed :global(.domino) {
		filter: drop-shadow(2px 2px 0 var(--shadow));
	}
	.tag {
		z-index: 2;
		align-self: start;
		justify-self: start;
		margin: -0.45rem 0 0 -0.45rem;
		padding: 0.08rem 0.3rem;
		display: inline-flex;
		align-items: center;
		gap: 0.15rem;
		border: 1.5px solid var(--line);
		background: var(--bg);
		color: var(--text);
		font-size: 0.72rem;
		font-weight: 600;
		line-height: 1.2;
		pointer-events: none;
	}
	.tag.ok {
		background: var(--text);
		color: var(--bg);
	}
	.tag.broken {
		background: var(--accent);
		border-color: var(--accent);
		color: #fff;
	}
	.note-slot {
		height: 1.9rem;
		margin: -0.3rem 0;
		display: grid;
		place-items: center;
	}
	.note {
		font-family: var(--font-mono);
		font-size: 0.78rem;
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		padding: 0.3rem 0.75rem;
		background: var(--text);
		color: var(--bg);
		box-shadow: 3px 3px 0 var(--shadow);
		animation: pop 0.18s ease-out;
	}
	.tray {
		width: min(100%, 24rem);
		min-height: 5.2rem;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: 0.6rem;
		padding: 0.75rem;
		border: 1.5px solid var(--line);
		background: var(--surface);
	}
	.piece {
		width: 4.4rem;
		height: 2.2rem;
		padding: 0;
		border: 0;
		background: none;
		outline-offset: 3px;
	}
	.piece.down {
		width: 2.2rem;
		height: 4.4rem;
	}
	.piece.held {
		outline: 2.5px solid var(--accent);
		--domino: var(--accent);
		--domino-edge: var(--accent);
		--domino-spot: #fff;
	}
	.tools {
		width: min(100%, 24rem);
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}
	.tool {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
		padding: 0.55rem 0;
		border: 1.5px solid var(--line);
		background: var(--surface);
		color: var(--text);
		font-family: var(--font-mono);
		font-size: 0.72rem;
		font-weight: 600;
		text-transform: uppercase;
	}
	.tool:disabled {
		opacity: 0.4;
	}
	.rules {
		width: min(100%, 24rem);
		margin: 0;
		padding: 0.5rem 0.75rem;
		list-style: none;
		display: grid;
		gap: 0.35rem;
		font-size: 0.85rem;
	}
	.rules li {
		display: grid;
		grid-template-columns: 1rem 2.4rem 1fr;
		align-items: center;
		gap: 0.5rem;
	}
	.rules li.ok {
		color: var(--muted);
		text-decoration: line-through;
	}
	.rules li.broken {
		color: var(--accent-text);
	}
	.swatch {
		width: 1rem;
		height: 1rem;
		border: 1.5px solid var(--line);
		background: var(--fill);
	}
	.sheet-actions {
		display: flex;
		gap: 0.75rem;
		justify-content: center;
		margin-top: 1.25rem;
	}
	.muted {
		color: var(--muted);
		margin: 0;
	}
	.time {
		color: var(--text);
		font-family: var(--font-display);
		font-size: 1.2rem;
	}
	.error {
		color: var(--accent-text);
	}
	@keyframes pop {
		from {
			transform: translateY(6px) scale(0.85);
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.note {
			animation: none;
		}
	}
</style>

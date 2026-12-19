<script lang="ts">
	import { onMount } from 'svelte';
	import {
		formatTime,
		regionStates,
		ruleLabel,
		ruleText,
		shareSpots,
		solveSpots,
		SPOTS_BUCKETS,
		SPOTS_LEVEL_NAMES,
		SPOTS_LEVELS,
		spotsBucket,
		spotsValues,
		type SpotsLevel,
		type SpotsPlacement,
		type SpotsPublic
	} from '@puzzlebox/engine';
	import Clock from '#lib/components/Clock.svelte';
	import Domino from '#lib/components/Domino.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Leaderboard from '#lib/components/Leaderboard.svelte';
	import LoadError from '#lib/components/LoadError.svelte';
	import Paused from '#lib/components/Paused.svelte';
	import Stats from '#lib/components/Stats.svelte';
	import { fetchPuzzle, type BoardRow } from '#lib/api.ts';
	import { playDay } from '#lib/day.ts';
	import { shareText } from '#lib/share.ts';
	import { sheet, sheetOpen } from '#lib/sheet.ts';
	import { getDay, recordResult } from '#lib/stats.ts';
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
		/** Finished by showing the answer rather than solving it. */
		gaveUp: boolean;
	}

	/** A domino being dragged: where it came from, where the pointer is, and where it would land. */
	interface Drag {
		d: number;
		from: 'tray' | 'board';
		turn: Turn;
		/** Centre of the dragged domino, in viewport pixels. */
		x: number;
		y: number;
		/** Size of one half, in pixels (a board square). */
		size: number;
		fit: SpotsPlacement | null;
	}

	const gameId = (l: SpotsLevel) => `spots-${l}`;

	const { archived } = playDay();
	let level = $state<SpotsLevel>('easy');
	let solvedLevels = $state<Set<SpotsLevel>>(new Set());
	/** Solved or given up today. */
	let playedLevels = $state<Set<SpotsLevel>>(new Set());
	let puzzle = $state<Puzzle | null>(null);
	let s = $state<Saved>({ placed: [], turns: [], seconds: 0, done: false, gaveUp: false });
	let picked = $state<number | null>(null);
	let drag = $state<Drag | null>(null);
	let boardEl = $state<HTMLDivElement | null>(null);
	let loadError = $state(false);
	let toast = $state('');
	let note = $state<{ text: string; id: number } | null>(null);
	let showResult = $state(false);
	/** Stops the clock and hides the board. */
	let paused = $state(false);
	let showRules = $state(false);
	let askGiveUp = $state(false);

	const W = $derived(puzzle?.width ?? 1);
	const present = $derived(new Set(puzzle?.cells ?? []));
	const regionOf = $derived.by(() => {
		const m = new Map<number, number>();
		puzzle?.regions.forEach((r, i) => r.cells.forEach((c) => m.set(c, i)));
		return m;
	});
	/** Region colours: neighbouring regions never share one, and each starts looking at a different colour so the board isn't two-tone. */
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
			while (k < 6 && taken.has((i + k) % 6)) k++;
			out[i] = (i + k) % 6;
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
	const placedCount = $derived(s.placed.filter(Boolean).length);
	const brokenCount = $derived(states.filter((st) => st === 'broken').length);
	const status = $derived(
		s.gaveUp
			? 'Answer shown'
			: s.done
			? `Solved in ${formatTime(s.seconds)}`
			: brokenCount
				? `${brokenCount} ${brokenCount === 1 ? 'rule' : 'rules'} broken`
				: `${placedCount} of ${puzzle?.dominoes.length ?? 0} placed`
	);

	const adjacent = (a: number, b: number) => (Math.abs(a - b) === 1 && Math.floor(a / W) === Math.floor(b / W)) || Math.abs(a - b) === W;
	const rc = (c: number) => [Math.floor(c / W), c % W] as const;

	onMount(() => {
		const asked = new URL(location.href).searchParams.get('level');
		const pick = (SPOTS_LEVELS as readonly string[]).includes(asked ?? '') ? (asked as SpotsLevel) : load<SpotsLevel>('spots:level', 'easy');
		void open(pick);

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

	function refreshSolved(date: string) {
		solvedLevels = new Set(SPOTS_LEVELS.filter((l) => getDay(gameId(l), date)?.solved));
		playedLevels = new Set(SPOTS_LEVELS.filter((l) => getDay(gameId(l), date)));
	}

	/** Switch to a level's puzzle for today, picking up where you left it. */
	async function open(l: SpotsLevel) {
		persist();
		puzzle = null;
		level = l;
		save('spots:level', l);
		showResult = false;
		paused = false;
		askGiveUp = false;
		picked = null;
		drag = null;
		press = null;
		const { date } = playDay();
		refreshSolved(date);
		try {
			const p = await fetchPuzzle<Puzzle>(gameId(l), date);
			if (level !== l) return; // switched again while loading
			const saved = load<Partial<Saved>>(`${gameId(l)}:${p.date}`, {});
			s = {
				placed: saved.placed?.length === p.dominoes.length ? saved.placed : p.dominoes.map(() => null),
				turns: saved.turns?.length === p.dominoes.length ? saved.turns : p.dominoes.map(() => 0 as Turn),
				seconds: saved.seconds ?? 0,
				done: saved.done ?? false,
				gaveUp: saved.gaveUp ?? false
			};
			puzzle = p;
			loadError = false;
			// After giving up, the board itself is what you came back to see.
			if (s.done && !s.gaveUp) showResult = true;
		} catch {
			if (level === l) loadError = true;
		}
	}

	/** Saved under the puzzle's own level, so it's safe to call while switching. */
	function persist() {
		if (puzzle) save(`${gameId(level)}:${puzzle.date}`, s);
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

	// ---- where a domino can go ----

	/** Which way a placed domino lies, as a turn. */
	function turnOf(p: SpotsPlacement): Turn {
		const lead = Math.min(p.a, p.b);
		const across = Math.abs(p.a - p.b) === 1;
		return across ? (p.a === lead ? 0 : 2) : p.a === lead ? 1 : 3;
	}

	/** Domino d with turn t, its top-left half on square lead: the placement, or null if it doesn't fit. */
	function fit(d: number, t: Turn, lead: number): SpotsPlacement | null {
		const across = t % 2 === 0;
		const other = across ? lead + 1 : lead + W;
		if (!present.has(lead) || !present.has(other) || !adjacent(lead, other)) return null;
		for (const c of [lead, other]) {
			const there = occupied.get(c);
			if (there !== undefined && there !== d) return null;
		}
		return t < 2 ? { a: lead, b: other } : { a: other, b: lead };
	}

	// ---- tapping ----

	/** Tapping a tray domino turns it and holds it, ready to drop on a tapped square. */
	function tapPiece(d: number) {
		if (s.done) return;
		picked = d;
		turn();
	}

	function turn() {
		if (picked === null || s.done) return;
		s.turns[picked] = ((s.turns[picked] + 1) % 4) as Turn;
		persist();
	}

	/** Tapped an empty square while holding a domino: put it down with the tapped square as either half. */
	function tapCell(c: number) {
		if (!puzzle || s.done) return;
		if (picked === null) return say('Drag a domino here');
		const t = s.turns[picked];
		const step = t % 2 === 0 ? 1 : W;
		const p = fit(picked, t, c) ?? fit(picked, t, c - step);
		if (!p) return say('It doesn’t fit there');
		s.placed[picked] = p;
		picked = null;
		afterChange();
	}

	/** Tapping a placed domino turns it where it lies, if there's room. */
	function turnPlaced(d: number) {
		const p = s.placed[d];
		if (!p || s.done) return;
		const t = turnOf(p);
		for (const lead of [Math.min(p.a, p.b), Math.max(p.a, p.b)]) {
			for (let k = 1; k < 4; k++) {
				// Either way the turned domino keeps one of its squares.
				const next = fit(d, ((t + k) % 4) as Turn, lead);
				if (next) {
					s.placed[d] = next;
					return afterChange();
				}
			}
		}
		say('No room to turn it');
	}

	function liftPlaced(d: number) {
		const p = s.placed[d];
		if (!p || s.done) return;
		s.turns[d] = turnOf(p);
		s.placed[d] = null;
		persist();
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
		if (!puzzle || e.ctrlKey || e.metaKey || e.altKey || showResult || paused) return;
		if (e.key === 'r' || e.key === 'R') turn();
		else if (e.key === 'Escape') {
			picked = null;
			drag = null;
			press = null;
		} else return;
		e.preventDefault();
	}

	// ---- dragging ----

	/** The pointer that went down on a domino, before and during a drag. */
	let press: { d: number; from: 'tray' | 'board'; id: number; x0: number; y0: number; touch: boolean } | null = null;
	/** When the last drag ended, so the click the browser fires right after it is ignored. */
	let dragEnded = 0;

	function pointerDown(e: PointerEvent, d: number, from: 'tray' | 'board') {
		if (s.done || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
		try {
			(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		} catch {
			// The pointer is already gone; the drag simply won't start.
		}
		press = { d, from, id: e.pointerId, x0: e.clientX, y0: e.clientY, touch: e.pointerType !== 'mouse' };
	}

	function pointerMove(e: PointerEvent) {
		if (!press || e.pointerId !== press.id || !boardEl || !puzzle) return;
		if (!drag && Math.hypot(e.clientX - press.x0, e.clientY - press.y0) < 6) return;
		const box = boardEl.getBoundingClientRect();
		const size = box.width / puzzle.width;
		const p = s.placed[press.d];
		const t = press.from === 'board' && p ? turnOf(p) : s.turns[press.d];
		const across = t % 2 === 0;
		// On touch screens the domino rides above the finger so it stays in sight.
		const x = e.clientX;
		const y = e.clientY - (press.touch ? size * (across ? 0.9 : 1.3) : 0);
		const col = Math.round((x - box.left - (across ? size : size / 2)) / size);
		const row = Math.round((y - box.top - (across ? size / 2 : size)) / size);
		const lead = col >= 0 && row >= 0 && col < puzzle.width && row < puzzle.height ? row * puzzle.width + col : -1;
		if (!drag) picked = null;
		drag = { d: press.d, from: press.from, turn: t, x, y, size, fit: lead >= 0 ? fit(press.d, t, lead) : null };
	}

	function pointerUp(e: PointerEvent) {
		if (!press || e.pointerId !== press.id) return;
		const done = drag;
		press = null;
		drag = null;
		if (!done) return; // A tap: the click handler takes it.
		dragEnded = performance.now();
		if (done.fit) {
			s.placed[done.d] = done.fit;
			s.turns[done.d] = done.turn;
			afterChange();
			return;
		}
		if (done.from === 'board' && boardEl) {
			const box = boardEl.getBoundingClientRect();
			const margin = done.size * 0.3;
			const off = done.x < box.left - margin || done.x > box.right + margin || done.y < box.top - margin || done.y > box.bottom + margin;
			if (off) liftPlaced(done.d);
		} else if (boardEl) {
			const box = boardEl.getBoundingClientRect();
			if (done.x > box.left && done.x < box.right && done.y > box.top && done.y < box.bottom) say('It doesn’t fit there');
		}
	}

	function pointerCancel() {
		press = null;
		drag = null;
	}

	/** Clicks that end a drag are not taps. */
	function unlessDragged(fn: () => void) {
		return () => {
			if (performance.now() - dragEnded > 400) fn();
		};
	}

	function placedKey(e: KeyboardEvent, d: number) {
		if (e.key === 'Backspace' || e.key === 'Delete') {
			e.preventDefault();
			liftPlaced(d);
		}
	}

	// ---- finish ----

	function finish() {
		if (!puzzle) return;
		s.done = true;
		persist();
		recordResult(gameId(level), puzzle.date, { solved: true, bucket: spotsBucket(s.seconds) }, archived);
		if (!archived) submitResult(gameId(level), puzzle.date, { placements: s.placed, seconds: s.seconds });
		refreshSolved(puzzle.date);
		say(`Solved in ${formatTime(s.seconds)}`);
		const l = level;
		setTimeout(() => {
			if (level === l) showResult = true;
		}, 1400);
	}

	/** Shows the finished board. The day counts as played but not solved, and nothing goes to the leaderboard. */
	function giveUp() {
		askGiveUp = false;
		if (!puzzle || s.done) return;
		const answer = solveSpots($state.snapshot(puzzle));
		if (!answer) return say('Couldn’t work out the answer');
		s.placed = answer;
		s.done = true;
		s.gaveUp = true;
		picked = null;
		persist();
		recordResult(gameId(level), puzzle.date, { solved: false, bucket: 'X' }, archived);
		refreshSolved(puzzle.date);
		boardEl?.scrollIntoView({ block: 'center' });
	}

	/** The next level not yet played today, to offer after finishing one. */
	const nextLevel = $derived(SPOTS_LEVELS.find((l) => l !== level && !playedLevels.has(l)));

	async function share() {
		if (!puzzle) return;
		const msg = await shareText(shareSpots(puzzle.number, level, s.seconds));
		if (msg) flash(msg);
	}

	// ---- drawing ----

	/**
	 * Lines around a square. Each square draws its own top and left line (thick between regions,
	 * dashed inside one) and its right and bottom line only at the board's edge.
	 */
	function lines(c: number): string {
		const mine = regionOf.get(c);
		const near = (n: number, inside: boolean) => inside && present.has(n);
		const same = (n: number) => regionOf.get(n) === mine;
		const out: string[] = [];
		const up = c - W;
		const left = c - 1;
		out.push(near(up, c >= W) ? (same(up) ? 'st' : 'et') : 'et');
		out.push(near(left, c % W > 0) ? (same(left) ? 'sl' : 'el') : 'el');
		if (!near(c + 1, c % W < W - 1)) out.push('er');
		if (!near(c + W, true)) out.push('eb');
		// Sides where the region ends, which Cozy Modern rounds off.
		if (!near(c + 1, c % W < W - 1) || !same(c + 1)) out.push('xr');
		if (!near(c + W, true) || !same(c + W)) out.push('xb');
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
			{#if puzzle}<span class="kicker">No. {puzzle.number}</span>{/if}
			<h1>Spots</h1>
		</div>
		{#if puzzle}
			<Clock seconds={s.seconds} done={s.done} bind:paused />
			<button class="square" aria-label="Clear the board" disabled={s.done || paused} onclick={reset}><Icon name="reset" size="1.25rem" /></button>
		{/if}
	</div>

	<div class="levels" role="tablist" aria-label="Difficulty">
		{#each SPOTS_LEVELS as l (l)}
			<button role="tab" aria-selected={level === l} class:on={level === l} onclick={() => level !== l && open(l)}>
				{SPOTS_LEVEL_NAMES[l]}
				{#if solvedLevels.has(l)}<Icon name="check" size="0.95em" label="solved" />{/if}
			</button>
		{/each}
	</div>

	{#if loadError}
		<LoadError retry={() => open(level)} />
	{:else if puzzle && paused}
		<Paused resume={() => (paused = false)} />
	{:else if puzzle}
		<div
			class="board"
			bind:this={boardEl}
			style="--cols: {puzzle.width}; --rows: {puzzle.height}"
			role="grid"
			aria-label="Board, {puzzle.cells.length} squares"
		>
			{#each puzzle.cells as c (c)}
				{@const ri = regionOf.get(c)}
				<button
					class="cell {lines(c)}"
					class:ruled={ri !== undefined}
					style="grid-area: {rc(c)[0] + 1} / {rc(c)[1] + 1}; {ri !== undefined ? `--fill: var(--t${colourOf[ri]})` : ''}"
					role="gridcell"
					aria-label={ri !== undefined ? ruleText(puzzle.regions[ri].rule) : 'No rule'}
					onclick={() => tapCell(c)}
				></button>
			{/each}

			{#if drag?.fit}
				{#each [drag.fit.a, drag.fit.b] as c (c)}
					<span class="target" style="grid-area: {rc(c)[0] + 1} / {rc(c)[1] + 1}" aria-hidden="true"></span>
				{/each}
			{/if}

			{#each s.placed as p, d (d)}
				{#if p}
					{@const sp = spanOf(p)}
					{@const [x, y] = puzzle.dominoes[d]}
					<button
						class="placed"
						class:lifted={drag?.d === d}
						disabled={s.done}
						style="grid-area: {sp.r + 1} / {sp.c + 1} / span {sp.across ? 1 : 2} / span {sp.across ? 2 : 1}"
						aria-label="Domino {x} and {y}. Tap to turn it, drag it to move it, or press Delete to put it back."
						onpointerdown={(e) => pointerDown(e, d, 'board')}
						onpointermove={pointerMove}
						onpointerup={pointerUp}
						onpointercancel={pointerCancel}
						onkeydown={(e) => placedKey(e, d)}
						onclick={unlessDragged(() => turnPlaced(d))}
					>
						<Domino a={sp.flipped ? y : x} b={sp.flipped ? x : y} vertical={!sp.across} />
					</button>
				{/if}
			{/each}

			{#each puzzle.regions as r, i (i)}
				{@const [lr, lc] = rc(Math.min(...r.cells))}
				<span class="tag mono {states[i]}" style="grid-area: {lr + 1} / {lc + 1}; --deep: var(--d{colourOf[i]})" aria-hidden="true">
					{#if states[i] === 'ok'}<Icon name="check" size="0.75em" />{/if}{ruleLabel(r.rule)}
				</span>
			{/each}
		</div>

		<div class="status-slot" aria-live="polite">
			{#if note}
				{#key note.id}<span class="status note">{note.text}</span>{/key}
			{:else}
				<span class="status" class:bad={brokenCount > 0 && !s.done} class:won={s.done && !s.gaveUp}>{status}</span>
			{/if}
		</div>

		{#if !s.done}
			<section class="tray box" aria-label="Dominoes to place">
				<header>
					<span>Dominoes</span>
					<span class="left">{puzzle.dominoes.length - placedCount} left</span>
				</header>
				<div class="slots">
					{#each puzzle.dominoes as [x, y], d (d)}
						{@const t = s.turns[d]}
						<div class="slot">
							{#if s.placed[d]}
								<span class="gap" aria-hidden="true"></span>
							{:else}
								<button
									class="piece"
									class:held={picked === d}
									class:lifted={drag?.d === d}
									class:down={t % 2 === 1}
									aria-pressed={picked === d}
									aria-label="Domino {x} and {y}{picked === d ? ', held. Tap to turn it again, or tap a square to put it there.' : '. Drag it onto the board, or tap to turn it and hold it.'}"
									onpointerdown={(e) => pointerDown(e, d, 'tray')}
									onpointermove={pointerMove}
									onpointerup={pointerUp}
									onpointercancel={pointerCancel}
									onclick={unlessDragged(() => tapPiece(d))}
								>
									<Domino a={t >= 2 ? y : x} b={t >= 2 ? x : y} vertical={t % 2 === 1} />
								</button>
							{/if}
						</div>
					{/each}
				</div>
			</section>
			<p class="hint">
				Drag a domino onto the board. Tap it to turn it. Drag it off the board to put it back.
				<button class="link" onclick={() => (showRules = !showRules)} aria-expanded={showRules}>{showRules ? 'Hide' : 'Show'} the rules</button>
			</p>
			{#if showRules}
				<ul class="rules box">
					{#each puzzle.regions as r, i (i)}
						<li class={states[i]}>
							<span class="swatch" style="--fill: var(--t{colourOf[i]})"></span>
							<span class="mono">{ruleLabel(r.rule)}</span>
							{ruleText(r.rule)}
						</li>
					{/each}
				</ul>
			{/if}
			<button class="btn" onclick={() => (askGiveUp = true)}>Give up</button>
		{:else if s.gaveUp}
			<div class="after">
				{#if nextLevel}<button class="btn primary" onclick={() => open(nextLevel)}>Try {SPOTS_LEVEL_NAMES[nextLevel]}</button>{/if}
				<button class="btn" onclick={() => (showResult = true)}>See stats</button>
			</div>
		{:else}
			<button class="btn primary" onclick={() => (showResult = true)}>See results</button>
		{/if}
	{/if}
</div>

{#if drag}
	{@const [x, y] = puzzle?.dominoes[drag.d] ?? [0, 0]}
	{@const across = drag.turn % 2 === 0}
	<div
		class="ghost"
		class:fits={drag.fit !== null}
		style="left: {drag.x}px; top: {drag.y}px; width: {drag.size * (across ? 2 : 1)}px; height: {drag.size * (across ? 1 : 2)}px"
		aria-hidden="true"
	>
		<Domino a={drag.turn >= 2 ? y : x} b={drag.turn >= 2 ? x : y} vertical={!across} />
	</div>
{/if}

{#if toast}<div class="toast" role="status">{toast}</div>{/if}

{#if askGiveUp && puzzle}
	<div class="sheet-backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && (askGiveUp = false)}>
		<div class="sheet" role="dialog" aria-modal="true" aria-label="Give up" tabindex="-1" use:sheet={() => (askGiveUp = false)}>
			<h2>Give up?</h2>
			<p class="muted">
				You’ll see the finished {SPOTS_LEVEL_NAMES[level].toLowerCase()} board. {#if !archived}Today counts as played but not solved, so it ends your {SPOTS_LEVEL_NAMES[level].toLowerCase()} streak.{/if}
			</p>
			<div class="sheet-actions">
				<button class="btn accent" onclick={giveUp}>Show the answer</button>
				<button class="btn" onclick={() => (askGiveUp = false)}>Keep playing</button>
			</div>
		</div>
	</div>
{/if}

{#if showResult && puzzle}
	<div class="sheet-backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && (showResult = false)}>
		<div class="sheet" role="dialog" aria-modal="true" aria-label="Results" tabindex="-1" use:sheet={() => (showResult = false)}>
			<h2>{s.gaveUp ? 'Not this time.' : 'Solved.'}</h2>
			<p class="muted">
				{#if s.gaveUp}{SPOTS_LEVEL_NAMES[level]}, answer shown{:else}{SPOTS_LEVEL_NAMES[level]} in <strong class="time">{formatTime(s.seconds)}</strong>{/if}
			</p>
			<Stats game={gameId(level)} buckets={SPOTS_BUCKETS} highlight={s.gaveUp ? '' : spotsBucket(s.seconds)} winLabel="Solved %" />
			<Leaderboard game={gameId(level)} date={puzzle.date} value={boardTime} />
			<div class="sheet-actions">
				{#if !s.gaveUp}<button class="btn accent" onclick={share}>Share</button>{/if}
				{#if nextLevel}
					<button class="btn" onclick={() => open(nextLevel)}>Try {SPOTS_LEVEL_NAMES[nextLevel]}</button>
				{:else}
					<button class="btn" onclick={() => (showResult = false)}>Close</button>
				{/if}
			</div>
		</div>
	</div>
{/if}

<style>
	.game {
		--w: min(100%, 24rem);
		display: grid;
		gap: 0.9rem;
		justify-items: center;
		-webkit-user-select: none;
		user-select: none;
		-webkit-touch-callout: none;
	}
	.bar {
		width: var(--w);
		display: grid;
		grid-template-columns: 1fr auto auto;
		align-items: end;
		gap: 0.75rem;
	}
	.title {
		display: grid;
		gap: 0.25rem;
	}
	.kicker {
		font-family: var(--font-mono);
		font-size: 0.7rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: var(--caps);
		color: var(--muted);
	}
	.title h1 {
		margin: 0;
		font-size: 2rem;
		line-height: 1;
		letter-spacing: -0.02em;
	}
	.square {
		border-radius: var(--r-round);
		width: 2.75rem;
		height: 2.75rem;
		display: grid;
		place-items: center;
		padding: 0;
		border: 1.5px solid var(--outline);
		background: var(--surface);
		box-shadow: var(--sh-3);
		color: var(--text);
	}
	.square:disabled {
		opacity: 0.4;
		box-shadow: none;
	}

	.levels {
		padding: var(--seg-pad);
		background: var(--seg-bg);
		border-radius: var(--r-pill);
		width: var(--w);
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		border: 1.5px solid var(--outline);
	}
	.levels button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.35rem;
		min-height: 2.5rem;
		padding: 0;
		border: 0;
		border-radius: var(--r-pill);
		background: var(--seg-btn);
		color: var(--text);
		font-family: var(--font-mono);
		font-size: 0.75rem;
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: var(--caps);
	}
	.levels button + button {
		border-left: 1.5px solid var(--outline);
	}
	.levels button.on {
		background: var(--seg-on);
		color: var(--seg-on-text);
		box-shadow: var(--sh-0);
	}

	/* ---- board ---- */
	.board {
		--cell: min(calc(88vw / var(--cols)), calc(21rem / var(--cols)), 3.75rem);
		--edge: 2.5px solid var(--line);
		--soft: 1px dashed color-mix(in srgb, var(--line) 22%, transparent);
		display: grid;
		grid-template-columns: repeat(var(--cols), var(--cell));
		grid-template-rows: repeat(var(--rows), var(--cell));
		margin: 0.9rem 0 0.2rem;
	}
	.cell {
		box-sizing: border-box;
		padding: 0;
		margin: 0;
		border: 0 solid transparent;
		background: var(--fill, var(--surface));
	}
	.cell:not(.ruled) {
		background: radial-gradient(circle, color-mix(in srgb, var(--text) 22%, transparent) 1px, transparent 1.6px) 0 0 / 10px 10px, var(--surface);
	}
	.cell.et {
		border-top: var(--edge);
	}
	.cell.st {
		border-top: var(--soft);
	}
	.cell.el {
		border-left: var(--edge);
	}
	.cell.sl {
		border-left: var(--soft);
	}
	.cell.er {
		border-right: var(--edge);
	}
	.cell.eb {
		border-bottom: var(--edge);
	}
	.target {
		z-index: 1;
		margin: calc(var(--cell) * 0.08);
		outline: 2.5px dashed var(--accent);
		outline-offset: -1px;
		background: color-mix(in srgb, var(--accent) 10%, transparent);
		pointer-events: none;
	}
	.placed {
		z-index: 2;
		padding: calc(var(--cell) * 0.07);
		margin: 0;
		border: 0;
		background: none;
		min-width: 0;
		min-height: 0;
		touch-action: none;
		cursor: grab;
	}
	.placed:disabled {
		cursor: default;
	}
	.placed :global(.domino),
	.piece :global(.domino) {
		filter: drop-shadow(var(--domino-shadow));
	}
	.lifted {
		opacity: 0.25;
	}
	.tag {
		z-index: 3;
		align-self: start;
		justify-self: start;
		margin: -0.65rem 0 0 -0.55rem;
		height: 1.35rem;
		box-sizing: border-box;
		padding: 0 0.35rem;
		display: inline-flex;
		align-items: center;
		gap: 0.15rem;
		border: 2px solid var(--line);
		background: var(--surface);
		color: var(--text);
		font-size: 0.78rem;
		font-weight: 600;
		line-height: 1;
		white-space: nowrap;
		pointer-events: none;
	}
	.tag.ok {
		background: var(--solid);
		color: var(--solid-text);
	}
	.tag.broken {
		background: var(--accent);
		border-color: var(--accent);
		color: #fff;
	}

	/* ---- status ---- */
	.status-slot {
		height: 2rem;
		display: grid;
		place-items: center;
	}
	.status {
		border-radius: var(--r-pill);
		display: inline-flex;
		align-items: center;
		height: 1.9rem;
		padding: 0 0.8rem;
		border: 1.5px solid var(--outline);
		font-family: var(--font-mono);
		font-size: 0.74rem;
		font-weight: 600;
		letter-spacing: 0.06em;
		text-transform: var(--caps);
	}
	.status.bad {
		background: var(--accent);
		border-color: var(--accent);
		color: #fff;
	}
	.status.won,
	.status.note {
		background: var(--solid);
		color: var(--solid-text);
	}
	.status.note {
		box-shadow: var(--sh-3);
		animation: pop 0.18s ease-out;
	}

	/* ---- tray ---- */
	.tray {
		width: var(--w);
		box-sizing: border-box;
		padding: 0;
	}
	.tray header {
		display: flex;
		justify-content: space-between;
		padding: 0.6rem 0.75rem;
		border-bottom: 1.5px solid var(--line);
		font-family: var(--font-mono);
		font-size: 0.7rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: var(--caps);
	}
	.tray .left {
		color: var(--muted);
	}
	.slots {
		--half: min(1.85rem, 9vw);
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.35rem;
		padding: 0.6rem;
	}
	.slot {
		height: calc(var(--half) * 2 + 0.6rem);
		display: grid;
		place-items: center;
	}
	.gap {
		border-radius: var(--r-s);
		width: calc(var(--half) * 2);
		height: var(--half);
		border: 1.5px dashed color-mix(in srgb, var(--line) 25%, transparent);
	}
	.piece {
		width: calc(var(--half) * 2);
		height: var(--half);
		padding: 0;
		border: 0;
		background: none;
		outline-offset: 4px;
		touch-action: none;
		cursor: grab;
	}
	.piece.down {
		width: var(--half);
		height: calc(var(--half) * 2);
	}
	.piece.held {
		outline: 2.5px solid var(--accent);
		--domino: var(--accent);
		--domino-edge: var(--accent);
		--domino-spot: #fff;
	}
	.ghost {
		position: fixed;
		z-index: 50;
		translate: -50% -50%;
		rotate: -3deg;
		pointer-events: none;
		--domino: var(--accent);
		--domino-edge: var(--accent);
		--domino-spot: #fff;
		filter: drop-shadow(var(--ghost-shadow));
	}
	/* Straight and a little see-through once it's over a spot it fits, so the outline shows. */
	.ghost.fits {
		rotate: 0deg;
		opacity: 0.85;
	}
	.hint {
		width: var(--w);
		margin: 0;
		font-size: 0.85rem;
		line-height: 1.5;
		color: var(--muted);
		text-align: center;
	}
	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--text);
		font: inherit;
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.rules {
		width: var(--w);
		box-sizing: border-box;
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
		border-radius: calc(var(--r-s) / 2);
		width: 1rem;
		height: 1rem;
		border: 1.5px solid var(--line);
		background: var(--fill);
	}
	.after {
		display: flex;
		gap: 0.75rem;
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
	@keyframes pop {
		from {
			transform: translateY(6px) scale(0.85);
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.status.note {
			animation: none;
		}
		.ghost {
			rotate: 0deg;
		}
	}
	/*
	 * Cozy Modern ("Soft tiles", see docs/design.md): each region is one rounded shape with a small
	 * gap around it, rules are pills in the region's own dark colour, and dominoes are light tiles.
	 */
	:global(:root[data-style='cozy']) .cell {
		--gap: 1.5px;
		--round: 14px;
		border: 0;
		background: var(--fill, var(--empty));
	}
	:global(:root[data-style='cozy']) .cell.et {
		margin-top: var(--gap);
	}
	:global(:root[data-style='cozy']) .cell.el {
		margin-left: var(--gap);
	}
	:global(:root[data-style='cozy']) .cell.xr {
		margin-right: var(--gap);
	}
	:global(:root[data-style='cozy']) .cell.xb {
		margin-bottom: var(--gap);
	}
	:global(:root[data-style='cozy']) .cell.et.el {
		border-top-left-radius: var(--round);
	}
	:global(:root[data-style='cozy']) .cell.et.xr {
		border-top-right-radius: var(--round);
	}
	:global(:root[data-style='cozy']) .cell.xb.el {
		border-bottom-left-radius: var(--round);
	}
	:global(:root[data-style='cozy']) .cell.xb.xr {
		border-bottom-right-radius: var(--round);
	}
	:global(:root[data-style='cozy']) .tag {
		height: 1.5rem;
		padding: 0 0.5rem;
		border-color: var(--deep);
		border-radius: var(--r-pill);
		color: var(--deep);
		font-weight: 800;
	}
	:global(:root[data-style='cozy']) .tag.ok {
		background: var(--deep);
		color: var(--on-deep);
	}
	:global(:root[data-style='cozy']) .tag.broken {
		border-color: var(--accent);
		color: #fff;
	}
	:global(:root[data-style='cozy']) .target {
		margin: calc(var(--cell) * 0.1);
		outline: 0;
		border-radius: 10px;
		background: color-mix(in srgb, var(--surface) 75%, transparent);
	}
	:global(:root[data-style='cozy']) .tray {
		border-radius: var(--r-l);
	}
	:global(:root[data-style='cozy']) .tray header {
		border-bottom: 0;
		padding: 0.8rem 1rem 0;
		font-size: 0.85rem;
	}
	/* Held and dragged dominoes keep their own colour here: a ring, or a lift off the board. */
	:global(:root[data-style='cozy']) .piece.held,
	:global(:root[data-style='cozy']) .ghost {
		--domino: inherit;
		--domino-edge: inherit;
		--domino-spot: inherit;
	}
	:global(:root[data-style='cozy']) .piece {
		border-radius: 8px;
	}
	:global(:root[data-style='cozy']) .ghost {
		rotate: 0deg;
		scale: 1.08;
	}
</style>

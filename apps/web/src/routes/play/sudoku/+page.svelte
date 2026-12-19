<script lang="ts">
	import { onMount } from 'svelte';
	import {
		conflicts,
		formatTime,
		noteClear,
		noteHas,
		noteToggle,
		shareSudoku,
		SUDOKU_BUCKETS,
		SUDOKU_LEVEL_NAMES,
		SUDOKU_LEVELS,
		sudokuBucket,
		sudokuPeers,
		unsealWord,
		type SudokuLevel,
		type SudokuPublic
	} from '@puzzlebox/engine';
	import Clock from '#lib/components/Clock.svelte';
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

	type Puzzle = SudokuPublic & { date: string; number: number };

	interface Saved {
		/** 0 = empty. Givens are included. */
		cells: number[];
		/** Pencil marks: digits 1-9 as bits. */
		notes: number[];
		seconds: number;
		/** Check, reveal or autocheck was used at some point. */
		helped: boolean;
		autocheck: boolean;
		/** Squares filled in by a reveal: they can't be changed. */
		revealed: number[];
		/** Squares a manual check found wrong; cleared when changed. */
		wrong: number[];
		done: boolean;
	}

	const blank = (givens = ''): Saved => ({
		cells: Array.from({ length: 81 }, (_, i) => Number(givens[i]) || 0),
		notes: Array(81).fill(0),
		seconds: 0,
		helped: false,
		autocheck: false,
		revealed: [],
		wrong: [],
		done: false
	});

	const gameId = (l: SudokuLevel) => `sudoku-${l}`;
	const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

	const { archived } = playDay();
	let level = $state<SudokuLevel>('easy');
	let puzzle = $state<Puzzle | null>(null);
	let answer = $state<number[]>([]);
	let s = $state<Saved>(blank());
	let cur = $state(0);
	let notesMode = $state(false);
	let loadError = $state(false);
	let toast = $state('');
	let note = $state<{ text: string; id: number } | null>(null);
	let menuOpen = $state(false);
	let showResult = $state(false);
	/** Stops the clock and hides the board. */
	let paused = $state(false);
	let menuEl = $state<HTMLElement | null>(null);
	let solvedLevels = $state<Set<SudokuLevel>>(new Set());
	/** Undo history for this sitting: earlier cells and notes. */
	let undoStack: Array<{ cells: number[]; notes: number[] }> = [];
	let canUndo = $state(false);

	const given = $derived(new Set(puzzle ? [...puzzle.givens].flatMap((c, i) => (c === '.' ? [] : [i])) : []));
	const revealed = $derived(new Set(s.revealed));
	const fixed = (i: number) => given.has(i) || revealed.has(i);
	const clashes = $derived(conflicts(s.cells));
	const wrong = $derived.by(() => {
		const out = new Set(s.wrong);
		if (s.autocheck) s.cells.forEach((d, i) => d && d !== answer[i] && out.add(i));
		return out;
	});
	const peers = $derived(new Set(sudokuPeers(cur)));
	const curDigit = $derived(s.cells[cur]);
	/** How many of each digit are on the board, to grey out finished ones on the pad. */
	const counts = $derived(DIGITS.map((d) => s.cells.filter((c) => c === d).length));

	onMount(() => {
		const asked = new URL(location.href).searchParams.get('level');
		const pick = (SUDOKU_LEVELS as readonly string[]).includes(asked ?? '') ? (asked as SudokuLevel) : load<SudokuLevel>('sudoku:level', 'easy');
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
		solvedLevels = new Set(SUDOKU_LEVELS.filter((l) => getDay(gameId(l), date)?.solved));
	}

	async function open(l: SudokuLevel) {
		persist();
		puzzle = null;
		level = l;
		save('sudoku:level', l);
		menuOpen = false;
		showResult = false;
		paused = false;
		undoStack = [];
		canUndo = false;
		const { date } = playDay();
		refreshSolved(date);
		try {
			const p = await fetchPuzzle<Puzzle>(gameId(l), date);
			if (level !== l) return; // switched again while loading
			answer = [...unsealWord(p.sealed, p.date)].map(Number);
			s = { ...blank(p.givens), ...load<Partial<Saved>>(`${gameId(l)}:${p.date}`, {}) };
			puzzle = p;
			loadError = false;
			cur = s.cells.findIndex((d) => !d);
			if (cur < 0) cur = 0;
			if (s.done) showResult = true;
		} catch {
			if (level === l) loadError = true;
		}
	}

	function persist() {
		if (puzzle) save(`${gameId(puzzle.level)}:${puzzle.date}`, s);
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

	// ---- entering digits ----

	function remember() {
		undoStack.push({ cells: s.cells.slice(), notes: s.notes.slice() });
		if (undoStack.length > 300) undoStack.shift();
		canUndo = true;
	}

	function enter(d: number) {
		if (!puzzle || s.done || fixed(cur)) return;
		if (notesMode) {
			if (s.cells[cur]) return;
			remember();
			s.notes[cur] = noteToggle(s.notes[cur], d);
			persist();
			return;
		}
		remember();
		if (s.cells[cur] === d) {
			s.cells[cur] = 0;
		} else {
			s.cells[cur] = d;
			s.notes[cur] = 0;
			// The digit can't go anywhere else in this row, column or box, so drop it from their notes.
			for (const p of sudokuPeers(cur)) s.notes[p] = noteClear(s.notes[p], d);
		}
		s.wrong = s.wrong.filter((w) => w !== cur);
		afterChange();
	}

	function erase() {
		if (!puzzle || s.done || fixed(cur) || (!s.cells[cur] && !s.notes[cur])) return;
		remember();
		if (s.cells[cur]) s.cells[cur] = 0;
		else s.notes[cur] = 0;
		s.wrong = s.wrong.filter((w) => w !== cur);
		persist();
	}

	function undo() {
		const last = undoStack.pop();
		canUndo = undoStack.length > 0;
		if (!last || !puzzle || s.done) return;
		// Revealed squares stay revealed.
		s.cells = last.cells.map((d, i) => (revealed.has(i) ? s.cells[i] : d));
		s.notes = last.notes;
		persist();
	}

	function afterChange() {
		persist();
		if (s.cells.some((d) => !d)) return;
		if (s.cells.every((d, i) => d === answer[i])) finish();
		else say('Not quite. Something’s off.');
	}

	function move(dr: number, dc: number) {
		const r = (Math.floor(cur / 9) + dr + 9) % 9;
		const c = ((cur % 9) + dc + 9) % 9;
		cur = r * 9 + c;
	}

	function onKeydown(e: KeyboardEvent) {
		if (!puzzle || e.altKey || showResult || paused) return;
		if (menuOpen) {
			if (e.key === 'Escape') menuOpen = false;
			return;
		}
		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') undo();
		else if (e.ctrlKey || e.metaKey) return;
		else if (/^[1-9]$/.test(e.key)) enter(Number(e.key));
		else if (e.key === '0' || e.key === 'Backspace' || e.key === 'Delete') erase();
		else if (e.key === 'ArrowLeft') move(0, -1);
		else if (e.key === 'ArrowRight') move(0, 1);
		else if (e.key === 'ArrowUp') move(-1, 0);
		else if (e.key === 'ArrowDown') move(1, 0);
		else if (e.key === 'n' || e.key === 'N' || e.key === ' ') notesMode = !notesMode;
		else return;
		e.preventDefault();
	}

	// ---- help menu ----

	function check(scope: 'square' | 'puzzle') {
		s.helped = true;
		const cells = (scope === 'square' ? [cur] : s.cells.map((_, i) => i)).filter((i) => s.cells[i] && !given.has(i));
		const bad = cells.filter((i) => s.cells[i] !== answer[i]);
		s.wrong = [...new Set([...s.wrong, ...bad])];
		menuOpen = false;
		persist();
		say(bad.length ? `${bad.length} wrong` : cells.length ? 'All correct so far' : 'Nothing to check yet');
	}

	function reveal(scope: 'square' | 'puzzle') {
		s.helped = true;
		remember();
		const shown = new Set(s.revealed);
		for (const i of scope === 'square' ? [cur] : s.cells.map((_, k) => k)) {
			if (s.cells[i] === answer[i]) continue;
			s.cells[i] = answer[i];
			s.notes[i] = 0;
			shown.add(i);
		}
		s.revealed = [...shown];
		s.wrong = s.wrong.filter((i) => s.cells[i] !== answer[i]);
		menuOpen = false;
		afterChange();
	}

	function toggleAutocheck() {
		s.autocheck = !s.autocheck;
		if (s.autocheck) s.helped = true;
		persist();
	}

	function clearAll() {
		remember();
		s.cells = s.cells.map((d, i) => (fixed(i) ? d : 0));
		s.notes = s.notes.map(() => 0);
		s.wrong = [];
		menuOpen = false;
		persist();
	}

	function onWindowClick(e: MouseEvent) {
		if (menuOpen && menuEl && !menuEl.contains(e.target as Node)) menuOpen = false;
	}

	// ---- finish ----

	function finish() {
		if (!puzzle) return;
		s.done = true;
		persist();
		recordResult(gameId(level), puzzle.date, { solved: true, bucket: sudokuBucket(s.seconds) }, archived);
		if (!archived) submitResult(gameId(level), puzzle.date, { grid: s.cells.join(''), seconds: s.seconds, helped: s.helped });
		refreshSolved(puzzle.date);
		say(`Solved in ${formatTime(s.seconds)}`);
		const l = level;
		setTimeout(() => {
			if (level === l) showResult = true;
		}, 1400);
	}

	const nextLevel = $derived(SUDOKU_LEVELS.find((l) => l !== level && !solvedLevels.has(l)));

	async function share() {
		if (!puzzle) return;
		const msg = await shareText(shareSudoku(puzzle.number, level, s.seconds, s.helped));
		if (msg) flash(msg);
	}
</script>

{#snippet boardTime(r: BoardRow)}
	<span class="board-time">
		{#if r.helped}<Icon name="buoy" size="1em" label="solved with help" />{/if}{formatTime(r.seconds ?? 0)}
	</span>
{/snippet}

<svelte:window onkeydown={onKeydown} onclick={onWindowClick} />
<svelte:head><title>Sudoku · Puzzlebox</title></svelte:head>

<div class="game">
	<div class="bar">
		<div class="title">
			<h1>Sudoku</h1>
			{#if puzzle}<span>#{puzzle.number}</span>{/if}
		</div>
		{#if puzzle}
			<Clock seconds={s.seconds} done={s.done} bind:paused />
			<div class="help" bind:this={menuEl}>
				<button
					class="buoy"
					class:on={s.autocheck}
					aria-label="Check and reveal"
					aria-haspopup="menu"
					aria-expanded={menuOpen}
					disabled={s.done || paused}
					onclick={() => (menuOpen = !menuOpen)}
				>
					<Icon name="buoy" size="1.45rem" />
				</button>
				{#if menuOpen}
					<div class="menu box" role="menu">
						<button class="row toggle" role="menuitemcheckbox" aria-checked={s.autocheck} onclick={toggleAutocheck}>
							<span>
								<strong>Autocheck</strong>
								<small>Mark wrong digits as you go</small>
							</span>
							<span class="switch" class:on={s.autocheck}></span>
						</button>
						<div class="group">
							<span class="label mono">Check</span>
							<div class="chips">
								<button role="menuitem" onclick={() => check('square')}>Square</button>
								<button role="menuitem" onclick={() => check('puzzle')}>Puzzle</button>
							</div>
						</div>
						<div class="group">
							<span class="label mono">Reveal</span>
							<div class="chips">
								<button role="menuitem" onclick={() => reveal('square')}>Square</button>
								<button role="menuitem" onclick={() => reveal('puzzle')}>Puzzle</button>
							</div>
						</div>
						<button class="row clear" role="menuitem" onclick={clearAll}>Clear my digits and notes</button>
						<p class="fine">Any of these marks your time as helped.</p>
					</div>
				{/if}
			</div>
		{/if}
	</div>

	<div class="levels" role="tablist" aria-label="Difficulty">
		{#each SUDOKU_LEVELS as l (l)}
			<button role="tab" aria-selected={level === l} class:on={level === l} onclick={() => level !== l && open(l)}>
				{SUDOKU_LEVEL_NAMES[l]}
				{#if solvedLevels.has(l)}<Icon name="check" size="0.95em" label="solved" />{/if}
			</button>
		{/each}
	</div>

	{#if loadError}
		<LoadError retry={() => open(level)} />
	{:else if puzzle && paused}
		<Paused resume={() => (paused = false)} />
	{:else if puzzle}
		<div class="grid" role="grid" aria-label="Sudoku">
			{#each s.cells as d, i (i)}
				<button
					class="cell"
					class:given={given.has(i)}
					class:peer={peers.has(i) && !s.done}
					class:same={!!curDigit && d === curDigit && !s.done}
					class:cur={i === cur && !s.done}
					class:clash={clashes.has(i) && !given.has(i)}
					class:wrong={wrong.has(i)}
					class:revealed={revealed.has(i)}
					class:edge-r={i % 9 === 2 || i % 9 === 5}
					class:edge-b={Math.floor(i / 9) === 2 || Math.floor(i / 9) === 5}
					role="gridcell"
					aria-label="Row {Math.floor(i / 9) + 1}, column {(i % 9) + 1}: {d || 'blank'}"
					onclick={() => (cur = i)}
				>
					{#if d}
						<span class="digit">{d}</span>
					{:else if s.notes[i]}
						<span class="notes" aria-hidden="true">
							{#each DIGITS as n (n)}<span>{noteHas(s.notes[i], n) ? n : ''}</span>{/each}
						</span>
					{/if}
				</button>
			{/each}
		</div>

		<div class="note-slot" aria-live="polite">
			{#if note}{#key note.id}<span class="note">{note.text}</span>{/key}{/if}
		</div>

		{#if !s.done}
			<div class="pad" class:notes-on={notesMode}>
				{#each DIGITS as n (n)}
					<button class="key" class:spent={counts[n - 1] >= 9} aria-label="{notesMode ? 'Note' : 'Enter'} {n}" onclick={() => enter(n)}>{n}</button>
				{/each}
			</div>
			<div class="tools">
				<button class="tool" onclick={undo} disabled={!canUndo}><Icon name="undo" size={20} /><span>Undo</span></button>
				<button class="tool" onclick={erase}><Icon name="backspace" size={20} /><span>Erase</span></button>
				<button class="tool" class:on={notesMode} aria-pressed={notesMode} onclick={() => (notesMode = !notesMode)}>
					<Icon name="pencil" size={20} /><span>Notes {notesMode ? 'on' : 'off'}</span>
				</button>
			</div>
		{:else}
			<button class="btn primary" onclick={() => (showResult = true)}>See results</button>
		{/if}
	{/if}
</div>

{#if toast}<div class="toast" role="status">{toast}</div>{/if}

{#if showResult && puzzle}
	<div class="sheet-backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && (showResult = false)}>
		<div class="sheet" role="dialog" aria-modal="true" aria-label="Results" tabindex="-1" use:sheet={() => (showResult = false)}>
			<h2>{s.helped ? 'Solved, with help.' : 'Solved.'}</h2>
			<p class="muted">
				{SUDOKU_LEVEL_NAMES[level]} in <strong class="time">{formatTime(s.seconds)}</strong>
				{#if s.helped}<br />Check, reveal or autocheck was used, so this ranks after clean solves.{/if}
			</p>
			<Stats game={gameId(level)} buckets={SUDOKU_BUCKETS} highlight={sudokuBucket(s.seconds)} winLabel="Solved %" />
			<Leaderboard game={gameId(level)} date={puzzle.date} value={boardTime} />
			<div class="sheet-actions">
				<button class="btn accent" onclick={share}>Share</button>
				{#if nextLevel}
					<button class="btn" onclick={() => open(nextLevel)}>Try {SUDOKU_LEVEL_NAMES[nextLevel]}</button>
				{:else}
					<button class="btn" onclick={() => (showResult = false)}>Close</button>
				{/if}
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
	.bar {
		width: min(100%, 26rem);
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
	.help {
		position: relative;
	}
	.buoy {
		border-radius: var(--r-round);
		width: 2.6rem;
		height: 2.6rem;
		display: grid;
		place-items: center;
		padding: 0;
		border: 1.5px solid var(--outline);
		background: var(--surface);
		box-shadow: var(--sh-3);
		color: var(--text);
	}
	.buoy:disabled {
		opacity: 0.4;
		box-shadow: none;
	}
	.buoy.on {
		background: var(--accent);
		border-color: var(--accent);
		color: #fff;
	}
	.board-time {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}
	.menu {
		position: absolute;
		right: 0;
		top: calc(100% + 0.6rem);
		z-index: 20;
		width: 17rem;
		padding: 0.4rem;
		display: grid;
		gap: 0.2rem;
		background: var(--bg);
		box-shadow: var(--sh-4);
	}
	.menu .row {
		border-radius: var(--r-s);
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
		padding: 0.6rem;
		border: 0;
		background: none;
		text-align: left;
		color: var(--text);
	}
	.menu .row:hover {
		background: var(--surface);
	}
	.menu small {
		display: block;
		color: var(--muted);
		font-size: 0.75rem;
	}
	.switch {
		border-radius: var(--r-pill);
		flex: none;
		width: 2.4rem;
		height: 1.3rem;
		border: 1.5px solid var(--outline);
		position: relative;
		background: var(--surface);
	}
	.switch::after {
		border-radius: var(--r-round);
		content: '';
		position: absolute;
		top: 2px;
		left: 2px;
		width: calc(1.3rem - 7px);
		height: calc(1.3rem - 7px);
		background: var(--text);
		transition: transform 0.15s;
	}
	.switch.on {
		background: var(--accent);
		border-color: var(--accent);
	}
	.switch.on::after {
		background: #fff;
		transform: translateX(1.1rem);
	}
	.group {
		padding: 0.4rem 0.6rem;
		border-top: 1px solid var(--border);
		display: grid;
		gap: 0.4rem;
	}
	.label {
		font-size: 0.7rem;
		text-transform: var(--caps);
		color: var(--muted);
	}
	.chips {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 0.4rem;
	}
	.chips button {
		border-radius: var(--r-s);
		padding: 0.45rem 0;
		border: 1.5px solid var(--line);
		background: var(--surface);
		color: var(--text);
		font-family: var(--font-mono);
		font-size: 0.72rem;
		text-transform: var(--caps);
	}
	.chips button:hover {
		background: var(--solid);
		color: var(--solid-text);
	}
	.menu .clear {
		border-top: 1px solid var(--border);
		font-size: 0.85rem;
	}
	.fine {
		margin: 0;
		padding: 0 0.6rem 0.4rem;
		font-size: 0.72rem;
		color: var(--muted);
	}
	.levels {
		padding: var(--seg-pad);
		background: var(--seg-bg);
		border-radius: var(--r-pill);
		width: min(100%, 26rem);
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		border: 1.5px solid var(--outline);
	}
	.levels button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.35rem;
		padding: 0.5rem 0;
		border: 0;
		border-radius: var(--r-pill);
		background: var(--seg-btn);
		color: var(--text);
		font-family: var(--font-mono);
		font-size: 0.75rem;
		font-weight: 600;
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
	.grid {
		border-radius: var(--r-m);
		overflow: var(--clip);
		width: min(100%, 26rem);
		aspect-ratio: 1;
		display: grid;
		/* minmax(0, 1fr) keeps every square the same size whatever it holds. */
		grid-template-columns: repeat(9, minmax(0, 1fr));
		grid-template-rows: repeat(9, minmax(0, 1fr));
		border: 2.5px solid var(--rule);
		background: var(--surface);
		box-shadow: var(--sh-4);
	}
	.cell {
		position: relative;
		min-width: 0;
		min-height: 0;
		overflow: hidden;
		padding: 0;
		border: 0;
		border-right: 1px solid var(--border);
		border-bottom: 1px solid var(--border);
		background: var(--surface);
		color: var(--text);
		display: grid;
		place-items: center;
	}
	.cell:nth-child(9n) {
		border-right: 0;
	}
	.cell:nth-child(n + 73) {
		border-bottom: 0;
	}
	.cell.edge-r {
		border-right: 2.5px solid var(--rule);
	}
	.cell.edge-b {
		border-bottom: 2.5px solid var(--rule);
	}
	.cell.given {
		background: color-mix(in srgb, var(--text) 7%, var(--surface));
	}
	.cell.peer {
		background: color-mix(in srgb, var(--cur) 9%, var(--surface));
	}
	.cell.same {
		background: color-mix(in srgb, var(--cur) 26%, var(--surface));
	}
	.cell.cur {
		background: var(--cur);
		color: var(--cur-text);
	}
	.digit {
		font-family: var(--font-display);
		font-size: clamp(1.1rem, 6vw, 1.6rem);
		font-weight: 500;
		line-height: 1;
	}
	.given .digit {
		font-weight: 700;
	}
	/* Your digits clash with another in the same row, column or box. */
	.cell.clash .digit {
		color: var(--accent-text);
		text-decoration: underline;
		text-decoration-thickness: 2px;
		text-underline-offset: 3px;
	}
	.cell.cur.clash .digit {
		color: var(--cur-text);
	}
	/* Wrong digits (checked or autocheck): a slash. */
	.cell.wrong .digit {
		color: var(--accent-text);
	}
	.cell.wrong::after {
		content: '';
		position: absolute;
		inset: 16%;
		background: linear-gradient(to top right, transparent calc(50% - 1px), var(--accent-text) calc(50% - 1px) calc(50% + 1px), transparent calc(50% + 1px));
		pointer-events: none;
	}
	.cell.cur.wrong .digit,
	.cell.cur.wrong::after {
		color: var(--cur-text);
		--accent-text: var(--cur-text);
	}
	.cell.revealed::before {
		content: '';
		position: absolute;
		top: 0;
		right: 0;
		border-style: solid;
		border-width: 0 0.45rem 0.45rem 0;
		border-color: transparent var(--accent) transparent transparent;
	}
	.cell.cur.revealed::before {
		border-right-color: var(--cur-text);
	}
	.notes {
		width: 100%;
		height: 100%;
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		grid-template-rows: repeat(3, 1fr);
		place-items: center;
		font-family: var(--font-mono);
		font-size: clamp(0.5rem, 2.4vw, 0.68rem);
		font-weight: 600;
		line-height: 1;
		color: var(--muted);
	}
	.cell.cur .notes {
		color: var(--cur-text);
	}
	.note-slot {
		height: 1.9rem;
		margin: -0.3rem 0;
		display: grid;
		place-items: center;
	}
	.note {
		border-radius: var(--r-pill);
		font-family: var(--font-mono);
		font-size: 0.78rem;
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: var(--caps);
		padding: 0.3rem 0.75rem;
		background: var(--text);
		color: var(--bg);
		box-shadow: var(--sh-3);
		animation: pop 0.18s ease-out;
	}
	.pad {
		width: min(100%, 26rem);
		display: grid;
		grid-template-columns: repeat(9, minmax(0, 1fr));
		gap: 0.3rem;
	}
	.key {
		border-radius: var(--r-s);
		box-shadow: var(--sh-0);
		height: 3.2rem;
		padding: 0;
		border: 1.5px solid var(--outline);
		background: var(--surface);
		color: var(--text);
		font-family: var(--font-display);
		font-size: 1.4rem;
		font-weight: 700;
	}
	.key:active {
		background: var(--solid);
		color: var(--solid-text);
	}
	.key.spent {
		opacity: 0.35;
	}
	.notes-on .key {
		font-family: var(--font-mono);
		font-size: 1rem;
		font-weight: 600;
		color: var(--muted);
		border-style: dashed;
		border-color: var(--rule);
	}
	.tools {
		width: min(100%, 26rem);
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.5rem;
	}
	.tool {
		border-radius: var(--r-m);
		box-shadow: var(--sh-0);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
		padding: 0.55rem 0;
		border: 1.5px solid var(--outline);
		background: var(--surface);
		color: var(--text);
		font-family: var(--font-mono);
		font-size: 0.72rem;
		font-weight: 600;
		text-transform: var(--caps);
	}
	.tool:disabled {
		opacity: 0.4;
	}
	.tool.on {
		background: var(--accent);
		border-color: var(--accent);
		color: #fff;
	}
	.sheet-actions {
		display: flex;
		gap: 0.75rem;
		justify-content: center;
		margin-top: 1.25rem;
	}
	.muted {
		color: var(--muted);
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
		.note,
		.switch::after {
			animation: none;
			transition: none;
		}
	}
</style>

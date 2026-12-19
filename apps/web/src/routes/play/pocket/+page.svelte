<script lang="ts">
	import { onMount } from 'svelte';
	import {
		formatTime,
		POCKET_BUCKETS,
		pocketBucket,
		sharePocket,
		unsealWord,
		type Dir,
		type PocketPublic
	} from '@puzzlebox/engine';
	import Clock from '#lib/components/Clock.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Keyboard from '#lib/components/Keyboard.svelte';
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

	type Puzzle = PocketPublic & { date: string; number: number };

	interface Saved {
		cells: string[];
		seconds: number;
		/** Check, reveal or autocheck was used at some point. */
		helped: boolean;
		autocheck: boolean;
		/** Squares known to be right (checked or revealed): they can't be typed over. */
		locked: number[];
		revealed: number[];
		/** Squares a manual check found wrong; cleared when retyped. */
		wrong: number[];
		done: boolean;
	}

	const SIZE = 5;
	const blank = (): Saved => ({
		cells: Array(SIZE * SIZE).fill(''),
		seconds: 0,
		helped: false,
		autocheck: false,
		locked: [],
		revealed: [],
		wrong: [],
		done: false
	});

	const { archived } = playDay();
	let puzzle = $state<Puzzle | null>(null);
	let answer = $state('');
	let s = $state<Saved>(blank());
	let cur = $state(0);
	let dir = $state<Dir>('across');
	let loadError = $state(false);
	let toast = $state('');
	let note = $state<{ text: string; id: number } | null>(null);
	let menuOpen = $state(false);
	let showResult = $state(false);
	/** Stops the clock and hides the board. */
	let paused = $state(false);
	let menuEl = $state<HTMLElement | null>(null);

	const clues = $derived(puzzle?.clues ?? []);
	const isBlock = (i: number) => puzzle?.blocks[i] === '#';
	/** For each square, the index of its across and down clue. */
	const owner = $derived.by(() => {
		const m: Record<Dir, number>[] = Array.from({ length: SIZE * SIZE }, () => ({ across: -1, down: -1 }));
		clues.forEach((c, ci) => c.cells.forEach((cell) => (m[cell][c.dir] = ci)));
		return m;
	});
	const numbers = $derived(new Map(clues.map((c) => [c.cells[0], c.n])));
	const active = $derived(puzzle ? (owner[cur][dir] >= 0 ? owner[cur][dir] : owner[cur][dir === 'across' ? 'down' : 'across']) : -1);
	const activeClue = $derived(active >= 0 ? clues[active] : null);
	const word = $derived(new Set(activeClue?.cells ?? []));
	const locked = $derived(new Set(s.locked));
	const revealed = $derived(new Set(s.revealed));
	const wrong = $derived.by(() => {
		const out = new Set(s.wrong);
		if (s.autocheck) s.cells.forEach((c, i) => c && c !== answer[i] && out.add(i));
		return out;
	});
	const across = $derived(clues.filter((c) => c.dir === 'across'));
	const down = $derived(clues.filter((c) => c.dir === 'down'));
	const sections = $derived([
		{ label: 'Across', list: across },
		{ label: 'Down', list: down }
	]);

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
			const p = await fetchPuzzle<Puzzle>('pocket', date);
			answer = unsealWord(p.sealed, p.date);
			s = { ...blank(), ...load<Partial<Saved>>(`pocket:${p.date}`, {}) };
			puzzle = p;
			loadError = false;
			cur = p.clues[0].cells[0];
			if (s.done) showResult = true;
		} catch {
			loadError = true;
		}
	}

	function persist() {
		if (puzzle) save(`pocket:${puzzle.date}`, s);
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

	// ---- moving around ----

	function select(i: number) {
		if (!puzzle || isBlock(i)) return;
		if (i === cur) dir = dir === 'across' ? 'down' : 'across';
		else cur = i;
		if (owner[i][dir] < 0) dir = dir === 'across' ? 'down' : 'across';
	}

	function goClue(ci: number) {
		const c = clues[ci];
		dir = c.dir;
		cur = c.cells.find((i) => !s.cells[i]) ?? c.cells[0];
	}

	/** Clues in solving order: all across, then all down. */
	const order = $derived([...across, ...down].map((c) => clues.indexOf(c)));

	function stepClue(delta: 1 | -1, onlyWithGaps = false) {
		const at = order.indexOf(active);
		for (let k = 1; k <= order.length; k++) {
			const ci = order[(at + delta * k + order.length * k) % order.length];
			if (!onlyWithGaps || clues[ci].cells.some((i) => !s.cells[i])) return goClue(ci);
		}
	}

	function move(dr: number, dc: number) {
		const want: Dir = dr ? 'down' : 'across';
		if (dir !== want && owner[cur][want] >= 0) {
			dir = want;
			return;
		}
		let r = Math.floor(cur / SIZE) + dr;
		let c = (cur % SIZE) + dc;
		while (r >= 0 && c >= 0 && r < SIZE && c < SIZE) {
			if (!isBlock(r * SIZE + c)) {
				cur = r * SIZE + c;
				return;
			}
			r += dr;
			c += dc;
		}
	}

	// ---- typing ----

	function setCell(i: number, letter: string) {
		if (locked.has(i)) return;
		s.cells[i] = letter;
		s.wrong = s.wrong.filter((w) => w !== i);
		if (s.autocheck && letter && letter === answer[i]) s.locked = [...s.locked, i];
	}

	function type(letter: string) {
		if (!puzzle || s.done || !activeClue) return;
		setCell(cur, letter);
		const cells = activeClue.cells;
		const at = cells.indexOf(cur);
		// Next empty square in this answer, wrapping; else on to the next answer with a gap.
		const next = [...cells.slice(at + 1), ...cells.slice(0, at)].find((i) => !s.cells[i]);
		if (next !== undefined) cur = next;
		else if (at < cells.length - 1) cur = cells[at + 1];
		else stepClue(1, true);
		afterChange();
	}

	function back() {
		if (!puzzle || s.done || !activeClue) return;
		if (s.cells[cur] && !locked.has(cur)) setCell(cur, '');
		else {
			const cells = activeClue.cells;
			const at = cells.indexOf(cur);
			if (at > 0) {
				cur = cells[at - 1];
				setCell(cur, '');
			}
		}
		persist();
	}

	function afterChange() {
		persist();
		const full = s.cells.every((c, i) => c || isBlock(i));
		if (!full) return;
		if (s.cells.every((c, i) => isBlock(i) || c === answer[i])) finish();
		else say('Not quite. Something’s off.');
	}

	function onKeydown(e: KeyboardEvent) {
		if (!puzzle || e.ctrlKey || e.metaKey || e.altKey || showResult || paused) return;
		if (menuOpen) {
			if (e.key === 'Escape') menuOpen = false;
			return;
		}
		if (/^[a-zA-Z]$/.test(e.key)) type(e.key.toLowerCase());
		else if (e.key === 'Backspace' || e.key === 'Delete') back();
		else if (e.key === 'ArrowLeft') move(0, -1);
		else if (e.key === 'ArrowRight') move(0, 1);
		else if (e.key === 'ArrowUp') move(-1, 0);
		else if (e.key === 'ArrowDown') move(1, 0);
		else if (e.key === 'Tab' || e.key === 'Enter') stepClue(e.shiftKey ? -1 : 1);
		else if (e.key === ' ') select(cur);
		else return;
		e.preventDefault();
	}

	function onkey(key: string) {
		if (key === 'enter') stepClue(1);
		else if (key === 'back') back();
		else type(key);
	}

	// ---- help menu ----

	type Scope = 'square' | 'word' | 'puzzle';
	const scopeCells = (scope: Scope): number[] =>
		scope === 'square' ? [cur] : scope === 'word' ? (activeClue?.cells ?? []) : answer.split('').flatMap((c, i) => (c === '#' ? [] : [i]));

	function check(scope: Scope) {
		s.helped = true;
		const cells = scopeCells(scope).filter((i) => s.cells[i]);
		const bad = cells.filter((i) => s.cells[i] !== answer[i]);
		s.wrong = [...new Set([...s.wrong, ...bad])];
		s.locked = [...new Set([...s.locked, ...cells.filter((i) => s.cells[i] === answer[i])])];
		menuOpen = false;
		persist();
		say(bad.length ? `${bad.length} wrong` : cells.length ? 'All correct so far' : 'Nothing to check yet');
	}

	function reveal(scope: Scope) {
		s.helped = true;
		const fixed = new Set(s.locked);
		const shown = new Set(s.revealed);
		for (const i of scopeCells(scope)) {
			// Letters that are already right just get confirmed; only changed ones count as revealed.
			if (s.cells[i] !== answer[i]) {
				s.cells[i] = answer[i];
				shown.add(i);
			}
			fixed.add(i);
		}
		s.locked = [...fixed];
		s.revealed = [...shown];
		s.wrong = s.wrong.filter((i) => s.cells[i] !== answer[i]);
		menuOpen = false;
		afterChange();
	}

	function toggleAutocheck() {
		s.autocheck = !s.autocheck;
		if (s.autocheck) {
			s.helped = true;
			s.locked = [...new Set([...s.locked, ...s.cells.flatMap((c, i) => (c && c === answer[i] ? [i] : []))])];
		}
		persist();
	}

	function clearAll() {
		s.cells = s.cells.map((c, i) => (locked.has(i) ? c : ''));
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
		recordResult('pocket', puzzle.date, { solved: true, bucket: pocketBucket(s.seconds) }, archived);
		if (!archived) submitResult('pocket', puzzle.date, { grid: s.cells.map((c, i) => (isBlock(i) ? '#' : c)).join(''), seconds: s.seconds, helped: s.helped });
		say(`Solved in ${formatTime(s.seconds)}`);
		setTimeout(() => (showResult = true), 1400);
	}

	async function share() {
		if (!puzzle) return;
		const msg = await shareText(sharePocket(puzzle.number, s.seconds, s.helped));
		if (msg) flash(msg);
	}
</script>

{#snippet boardTime(r: BoardRow)}
	<span class="board-time">
		{#if r.helped}<Icon name="buoy" size="1em" label="solved with help" />{/if}{formatTime(r.seconds ?? 0)}
	</span>
{/snippet}

<svelte:window onkeydown={onKeydown} onclick={onWindowClick} />
<svelte:head><title>Pocket Crossword · Puzzlebox</title></svelte:head>

<div class="game">
	<div class="bar">
		<div class="title">
			<h1>Pocket</h1>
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
								<small>Mark wrong letters as you type</small>
							</span>
							<span class="switch" class:on={s.autocheck}></span>
						</button>
						<div class="group">
							<span class="label mono">Check</span>
							<div class="chips">
								<button role="menuitem" onclick={() => check('square')}>Square</button>
								<button role="menuitem" onclick={() => check('word')}>Word</button>
								<button role="menuitem" onclick={() => check('puzzle')}>Puzzle</button>
							</div>
						</div>
						<div class="group">
							<span class="label mono">Reveal</span>
							<div class="chips">
								<button role="menuitem" onclick={() => reveal('square')}>Square</button>
								<button role="menuitem" onclick={() => reveal('word')}>Word</button>
								<button role="menuitem" onclick={() => reveal('puzzle')}>Puzzle</button>
							</div>
						</div>
						<button class="row clear" role="menuitem" onclick={clearAll}>Clear unconfirmed letters</button>
						<p class="fine">Any of these marks your time as helped.</p>
					</div>
				{/if}
			</div>
		{/if}
	</div>

	{#if loadError}
		<LoadError retry={start} />
	{:else if puzzle && paused}
		<Paused resume={() => (paused = false)} />
	{:else if puzzle}
		<div class="cols">
			<div class="play">
				<div class="grid" role="grid" aria-label="Crossword">
					{#each puzzle.blocks.split('') as b, i (i)}
						{#if b === '#'}
							<div class="cell block" role="presentation"></div>
						{:else}
							<button
								class="cell"
								class:word={word.has(i)}
								class:cur={i === cur && !s.done}
								class:wrong={wrong.has(i)}
								class:revealed={revealed.has(i)}
								class:done={s.done}
								role="gridcell"
								aria-label="{numbers.get(i) ? `${numbers.get(i)}, ` : ''}{s.cells[i] || 'blank'}"
								onclick={() => select(i)}
							>
								{#if numbers.get(i)}<span class="num">{numbers.get(i)}</span>{/if}
								<span class="letter">{s.cells[i]}</span>
							</button>
						{/if}
					{/each}
				</div>

				<div class="note-slot" aria-live="polite">
					{#if note}{#key note.id}<span class="note">{note.text}</span>{/key}{/if}
				</div>

				{#if activeClue && !s.done}
					<div class="cluebar">
						<button class="arrow" aria-label="Previous clue" onclick={() => stepClue(-1)}><Icon name="chevron-left" size={22} /></button>
						<button class="text" onclick={() => select(cur)}>
							<span class="tag mono">{activeClue.n}{activeClue.dir === 'across' ? 'A' : 'D'}</span>
							{activeClue.text}
						</button>
						<button class="arrow" aria-label="Next clue" onclick={() => stepClue(1)}><Icon name="chevron-right" size={22} /></button>
					</div>
					<div class="kb"><Keyboard {onkey} /></div>
				{:else if s.done}
					<button class="btn primary" onclick={() => (showResult = true)}>See results</button>
				{/if}
			</div>

			<div class="lists">
				{#each sections as { label, list } (label)}
					<section>
						<h2 class="mono">{label}</h2>
						<ol>
							{#each list as c (c.dir + c.n)}
								<li>
									<button class:on={activeClue === c} onclick={() => goClue(clues.indexOf(c))}>
										<span class="n mono">{c.n}</span><span>{c.text}</span>
									</button>
								</li>
							{/each}
						</ol>
					</section>
				{/each}
			</div>
		</div>
		<p class="credit">Answers chosen with the Crossword Nexus Collaborative Word List.</p>
	{/if}
</div>

{#if toast}<div class="toast" role="status">{toast}</div>{/if}

{#if showResult && puzzle}
	<div class="sheet-backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && (showResult = false)}>
		<div class="sheet" role="dialog" aria-modal="true" aria-label="Results" tabindex="-1" use:sheet={() => (showResult = false)}>
			<h2>{s.helped ? 'Solved, with help.' : 'Solved.'}</h2>
			<p class="muted">
				Your time: <strong class="time">{formatTime(s.seconds)}</strong>
				{#if s.helped}<br />Check, reveal or autocheck was used, so this ranks after clean solves.{/if}
			</p>
			<Stats game="pocket" buckets={POCKET_BUCKETS} highlight={pocketBucket(s.seconds)} winLabel="Solved %" />
			<Leaderboard game="pocket" date={puzzle.date} value={boardTime} />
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
	.cols,
	.play {
		width: 100%;
		display: grid;
		gap: 0.8rem;
		justify-items: center;
	}
	.bar {
		width: min(100%, 22rem);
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
		grid-template-columns: repeat(3, 1fr);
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
	.grid {
		border-radius: var(--r-m);
		overflow: var(--clip);
		width: min(88vw, 20rem);
		aspect-ratio: 1;
		display: grid;
		/* minmax(0, 1fr): plain 1fr lets a square grow to fit its letter and squeeze its neighbours. */
		grid-template-columns: repeat(5, minmax(0, 1fr));
		grid-template-rows: repeat(5, minmax(0, 1fr));
		border: 2px solid var(--grid-edge);
		background: var(--grid-line);
		gap: 1.5px;
		box-shadow: var(--sh-4);
	}
	.cell {
		position: relative;
		min-width: 0;
		min-height: 0;
		overflow: hidden;
		padding: 0;
		border: 0;
		background: var(--surface);
		color: var(--text);
		display: grid;
		place-items: center;
	}
	.cell.block {
		background: var(--block);
	}
	.cell.word {
		background: color-mix(in srgb, var(--cur) 16%, var(--surface));
	}
	.cell.cur {
		background: var(--cur);
		color: var(--cur-text);
	}
	.cell.done {
		background: var(--surface);
		color: var(--text);
	}
	.num {
		position: absolute;
		top: 0.15rem;
		left: 0.25rem;
		font-family: var(--font-mono);
		font-size: 0.62rem;
		font-weight: 600;
		line-height: 1;
	}
	.letter {
		font-family: var(--font-display);
		font-size: clamp(1.4rem, 8vw, 2rem);
		font-weight: 700;
		text-transform: uppercase;
		line-height: 1;
	}
	/* Wrong letters: red with a slash. */
	.cell.wrong .letter {
		color: var(--accent-text);
	}
	.cell.wrong::after {
		content: '';
		position: absolute;
		inset: 18%;
		background: linear-gradient(to top right, transparent calc(50% - 1px), var(--accent-text) calc(50% - 1px) calc(50% + 1px), transparent calc(50% + 1px));
		pointer-events: none;
	}
	.cell.cur.wrong .letter,
	.cell.cur.wrong::after {
		color: var(--cur-text);
		--accent-text: var(--cur-text);
	}
	/* Revealed letters: a corner flag. */
	.cell.revealed::before {
		content: '';
		position: absolute;
		top: 0;
		right: 0;
		border-style: solid;
		border-width: 0 0.6rem 0.6rem 0;
		border-color: transparent var(--accent) transparent transparent;
	}
	.cell.cur.revealed::before {
		border-right-color: var(--cur-text);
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
	.cluebar {
		border-radius: var(--r-m);
		width: 100%;
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: stretch;
		border: 1.5px solid var(--outline);
		background: color-mix(in srgb, var(--cur) 16%, var(--surface));
		min-height: 3.6rem;
	}
	.cluebar .arrow {
		width: 2.4rem;
		display: grid;
		place-items: center;
		border: 0;
		background: none;
		color: var(--text);
		font-size: 1.6rem;
	}
	.cluebar .text {
		border: 0;
		background: none;
		color: var(--text);
		text-align: left;
		font-size: 0.95rem;
		line-height: 1.3;
		padding: 0.5rem 0.2rem;
	}
	.tag {
		font-weight: 600;
		margin-right: 0.4rem;
		color: var(--accent-text);
	}
	.kb {
		width: 100%;
	}
	.lists {
		width: 100%;
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 1rem;
		margin-top: 0.5rem;
	}
	.lists h2 {
		margin: 0 0 0.4rem;
		font-size: 0.75rem;
		text-transform: var(--caps);
		padding-bottom: 0.3rem;
		border-bottom: 1.5px solid var(--line);
	}
	.lists ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.1rem;
	}
	.lists li button {
		border-radius: var(--r-s);
		width: 100%;
		display: grid;
		grid-template-columns: 1.4rem 1fr;
		gap: 0.3rem;
		padding: 0.35rem 0.3rem;
		border: 0;
		background: none;
		color: var(--text);
		text-align: left;
		font-size: 0.85rem;
		line-height: 1.3;
	}
	.lists li button.on {
		background: color-mix(in srgb, var(--cur) 16%, var(--surface));
	}
	.lists .n {
		font-weight: 600;
	}
	.credit {
		margin: 0.25rem 0 0;
		font-size: 0.7rem;
		color: var(--muted);
		text-align: center;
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
	@media (max-width: 30rem) {
		.lists {
			grid-template-columns: 1fr;
		}
	}
	/* Room for the clues beside the grid, so nothing needs scrolling. */
	@media (min-width: 900px) {
		.bar {
			width: 100%;
		}
		.cols {
			grid-template-columns: minmax(0, 27rem) minmax(0, 1fr);
			gap: 2.5rem;
			align-items: start;
		}
		.grid {
			width: clamp(17rem, 100vh - 27rem, 27rem);
		}
		.lists {
			grid-template-columns: 1fr;
			gap: 1.5rem;
			margin-top: 0;
		}
		.lists li button {
			font-size: 1rem;
			padding: 0.5rem 0.4rem;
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

<script lang="ts">
	import { onMount } from 'svelte';
	import {
		shapeProblem,
		shareSides,
		sideMap,
		SIDES_MIN,
		sidesBucket,
		sidesHash,
		unsealWord,
		type SidesPublic
	} from '@puzzlebox/engine';
	import Icon from '#lib/components/Icon.svelte';
	import Leaderboard from '#lib/components/Leaderboard.svelte';
	import Stats from '#lib/components/Stats.svelte';
	import { fetchPuzzle, prefetchTomorrow } from '#lib/api.ts';
	import { playDay } from '#lib/day.ts';
	import { pressesButton, releaseClicked, releaseFocus } from '#lib/keys.ts';
	import { shareText } from '#lib/share.ts';
	import { sheet } from '#lib/sheet.ts';
	import { recordResult } from '#lib/stats.ts';
	import { load, save } from '#lib/storage.ts';
	import { submitResult } from '#lib/sync.ts';

	type Puzzle = SidesPublic & { date: string; number: number; sealed: string };

	const BUCKETS = ['1', '2', '3', '4', '5', '6+'];
	/** Where each tile sits on the board, in % of its width: three per side, clockwise from the top. */
	const STEPS = [26, 50, 74];
	const EDGE = 12;
	function spot(side: number, i: number): [number, number] {
		const t = STEPS[i];
		if (side === 0) return [t, EDGE];
		if (side === 1) return [100 - EDGE, t];
		if (side === 2) return [100 - t, 100 - EDGE];
		return [EDGE, 100 - t];
	}

	const { archived } = playDay();
	let puzzle = $state<Puzzle | null>(null);
	let words = $state<string[]>([]);
	let current = $state('');
	let loadError = $state('');
	let toast = $state('');
	let note = $state<{ text: string; good: boolean; id: number } | null>(null);
	let shaking = $state(false);
	let showResult = $state(false);
	let hashes = new Set<string>();

	const map = $derived(puzzle ? sideMap(puzzle.sides) : new Map<string, number>());
	const tiles = $derived(
		puzzle ? puzzle.sides.flatMap((side, s) => side.map((letter, i) => ({ letter, side: s, at: spot(s, i) }))) : []
	);
	const at = $derived(new Map(tiles.map((t) => [t.letter, t.at])));
	const used = $derived(new Set(words.join('')));
	const solved = $derived(used.size === 12);
	/** The first letter of a later word is fixed: it's the last letter of the word before. */
	const locked = $derived(words.length ? 1 : 0);
	const pair = $derived(puzzle ? unsealWord(puzzle.sealed, puzzle.date).split(' ') : []);

	const line = (w: string) =>
		w
			.split('')
			.map((c) => at.get(c)?.join(','))
			.filter(Boolean)
			.join(' ');

	onMount(async () => {
		const { date } = playDay();
		try {
			const p = await fetchPuzzle<Puzzle>('foursides', date);
			hashes = new Set(p.hashes);
			words = load<string[]>(`foursides:${p.date}`, []);
			puzzle = p;
			if (new Set(words.join('')).size === 12) showResult = true;
			else if (words.length) current = words[words.length - 1].slice(-1);
			if (!archived) prefetchTomorrow('foursides', date);
		} catch {
			loadError = 'Couldn’t load the puzzle. Check your connection and try again.';
		}
	});

	function flash(text: string, ms = 1600) {
		toast = text;
		setTimeout(() => {
			if (toast === text) toast = '';
		}, ms);
	}

	let noteId = 0;
	function say(text: string, good: boolean, ms = 1400) {
		const id = ++noteId;
		note = { text, good, id };
		setTimeout(() => {
			if (note?.id === id) note = null;
		}, ms);
	}

	function reject(text: string) {
		say(text, false);
		shaking = true;
		setTimeout(() => (shaking = false), 450);
	}

	function persist() {
		if (puzzle) save(`foursides:${puzzle.date}`, words);
	}

	function press(letter: string) {
		if (!puzzle || solved || !map.has(letter)) return;
		const prev = current[current.length - 1];
		if (prev && map.get(prev) === map.get(letter)) return reject('Use another side');
		if (current.length >= 16) return;
		note = null;
		current += letter;
	}

	function back() {
		if (!puzzle || solved) return;
		if (current.length > locked) current = current.slice(0, -1);
		else if (words.length) {
			// Backing past the fixed letter reopens the previous word for editing.
			current = words[words.length - 1];
			words = words.slice(0, -1);
			persist();
		}
	}

	function enter() {
		if (!puzzle || solved) return;
		const w = current;
		if (w.length < SIDES_MIN) return reject('Too short');
		if (shapeProblem(w, map) || !hashes.has(sidesHash(w, puzzle.date))) return reject('Not in word list');
		const before = used.size;
		words = [...words, w];
		persist();
		if (used.size === 12) return finish(puzzle.date);
		current = w[w.length - 1];
		const fresh = used.size - before;
		say(fresh ? `+${fresh} · ${12 - used.size} to go` : `${12 - used.size} to go`, fresh > 0);
	}

	function restart() {
		if (!puzzle || solved || (!words.length && !current)) return;
		words = [];
		current = '';
		persist();
	}

	function finish(date: string) {
		current = '';
		recordResult('foursides', date, { solved: true, bucket: sidesBucket(words.length) }, archived);
		if (!archived) submitResult('foursides', date, { words });
		say(words.length <= 2 ? `Perfect! ${words.length} words` : `Solved in ${words.length} words`, true, 2200);
		setTimeout(() => (showResult = true), 1600);
	}

	function onKeydown(e: KeyboardEvent) {
		if (e.ctrlKey || e.metaKey || e.altKey || showResult) return;
		if (e.key === 'Enter') {
			if (!pressesButton(e)) enter();
		} else if (e.key === 'Backspace') back();
		else if (/^[a-zA-Z]$/.test(e.key)) {
			releaseFocus();
			press(e.key.toLowerCase());
		}
	}

	async function share() {
		if (!puzzle) return;
		const msg = await shareText(shareSides(puzzle.number, words));
		if (msg) flash(msg);
	}
</script>

{#snippet chain(list: string[])}
	<strong class="words">
		{#each list as w, i (i)}{#if i}<Icon name="arrow-right" size="0.85em" label="then" />{/if}{w}{/each}
	</strong>
{/snippet}

<svelte:window onkeydown={onKeydown} onclick={releaseClicked} />
<svelte:head><title>Four Sides · Puzzlebox</title></svelte:head>

<div class="game">
	<div class="title">
		<h1>Four Sides</h1>
		{#if puzzle}<span>#{puzzle.number}</span>{/if}
	</div>

	{#if loadError}
		<p class="error">{loadError}</p>
	{:else if puzzle}
		<div class="chain">
			<span class="mono count">{words.length} word{words.length === 1 ? '' : 's'} · {12 - used.size} letters left · par {puzzle.par}</span>
			{#if words.length}
				<span class="list">{#each words as w, i (i)}{#if i}<span class="dash"><Icon name="arrow-right" size="0.9em" /></span>{/if}<span>{w}</span>{/each}</span>
			{:else}
				<span class="hint">Use every letter. Words chain end to start.</span>
			{/if}
		</div>

		<div class="entry" class:shake={shaking} aria-live="polite">
			{#each current.split('') as c, i (i)}<span class:fixed={i < locked}>{c}</span>{/each}<span class="caret"></span>
		</div>
		<div class="note-slot" aria-live="polite">
			{#if note}{#key note.id}<span class="note" class:good={note.good}>{note.text}</span>{/key}{/if}
		</div>

		<div class="board">
			<svg aria-hidden="true" viewBox="0 0 100 100">
				<rect x={EDGE} y={EDGE} width={100 - EDGE * 2} height={100 - EDGE * 2} class="frame" />
				{#each words as w, i (i)}<polyline points={line(w)} class="past" />{/each}
				{#if current.length > 1}<polyline points={line(current)} class="now" />{/if}
			</svg>
			{#each tiles as t (t.letter)}
				<button
					class="tile"
					class:used={used.has(t.letter)}
					class:in-word={current.includes(t.letter)}
					class:last={current[current.length - 1] === t.letter}
					style="left: {t.at[0]}%; top: {t.at[1]}%"
					onclick={() => press(t.letter)}>{t.letter}</button
				>
			{/each}
		</div>

		<div class="actions">
			{#if solved}
				<button class="btn primary" onclick={() => (showResult = true)}>See results</button>
			{:else}
				<button class="btn" onclick={restart}>Restart</button>
				<button class="btn" onclick={back}>Delete</button>
				<button class="btn primary" onclick={enter}>Enter</button>
			{/if}
		</div>
	{/if}
</div>

{#if toast}<div class="toast" role="status">{toast}</div>{/if}

{#if showResult && puzzle}
	<div class="sheet-backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && (showResult = false)}>
		<div class="sheet" role="dialog" aria-modal="true" aria-label="Results" tabindex="-1" use:sheet={() => (showResult = false)}>
			<h2>{words.length <= 2 ? 'Perfect.' : 'Solved.'}</h2>
			<p class="muted">
				{words.length} words: {@render chain(words)}
			</p>
			{#if pair.length === 2 && pair.join() !== words.join()}
				<p class="muted">Two-word answer: {@render chain(pair)}</p>
			{/if}
			<Stats game="foursides" buckets={BUCKETS} highlight={sidesBucket(words.length)} />
			<Leaderboard game="foursides" date={puzzle.date} />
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
		gap: 0.9rem;
		justify-items: center;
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
	.chain {
		border-radius: var(--r-m);
		box-shadow: var(--sh-0);
		width: 100%;
		display: grid;
		gap: 0.35rem;
		background: var(--surface);
		border: 1.5px solid var(--outline);
		padding: 0.65rem 0.9rem;
	}
	.count {
		font-size: 0.7rem;
		text-transform: var(--caps);
		color: var(--muted);
	}
	.list {
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 0.4rem;
		font-family: var(--font-display);
		font-weight: 700;
		text-transform: uppercase;
	}
	.dash {
		color: var(--muted);
		display: inline-flex;
		align-items: center;
	}
	.hint {
		color: var(--muted);
	}
	.entry {
		min-height: 2.8rem;
		font-family: var(--font-display);
		font-size: 2.1rem;
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		display: flex;
		align-items: center;
	}
	.entry .fixed {
		color: var(--muted);
	}
	.caret {
		width: 3px;
		height: 2rem;
		background: var(--accent);
		margin-left: 3px;
		animation: blink 1s steps(1) infinite;
	}
	.note-slot {
		height: 2.1rem;
		margin-top: -0.6rem;
		display: grid;
		place-items: center;
	}
	.note {
		border-radius: var(--r-pill);
		font-family: var(--font-mono);
		font-size: 0.8rem;
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: var(--caps);
		padding: 0.35rem 0.8rem;
		background: var(--text);
		color: var(--bg);
		box-shadow: var(--sh-3);
		animation: pop 0.18s ease-out;
	}
	.note.good {
		background: var(--accent);
		color: #fff;
		box-shadow: var(--sh-good);
	}
	.board {
		position: relative;
		width: min(86vw, 21rem);
		aspect-ratio: 1;
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		fill: none;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.frame {
		rx: var(--frame-rx);
		stroke: var(--rule);
		stroke-width: 0.7;
	}
	.past {
		stroke: var(--muted);
		stroke-width: 0.8;
		stroke-dasharray: 2 1.6;
	}
	.now {
		stroke: var(--accent);
		stroke-width: 1.4;
	}
	.tile {
		border-radius: var(--r-m);
		position: absolute;
		width: min(15vw, 3.4rem);
		aspect-ratio: 1;
		transform: translate(-50%, -50%);
		padding: 0;
		border: 1.5px solid var(--outline);
		background: var(--surface);
		box-shadow: var(--sh-3);
		font-family: var(--font-display);
		font-size: 1.6rem;
		font-weight: 700;
		text-transform: uppercase;
	}
	.tile:active {
		transform: translate(-50%, -50%) var(--press);
		box-shadow: var(--sh-1);
	}
	.tile.used {
		background: var(--solid);
		color: var(--solid-text);
	}
	.tile.in-word {
		outline: 3px solid var(--accent);
		outline-offset: 2px;
	}
	.tile.last {
		background: var(--accent);
		border-color: var(--accent);
		color: #fff;
	}
	.actions,
	.sheet-actions {
		display: flex;
		gap: 0.75rem;
		justify-content: center;
		flex-wrap: wrap;
	}
	.sheet-actions {
		margin-top: 1.25rem;
	}
	.muted {
		color: var(--muted);
	}
	.words {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.3em;
		color: var(--text);
		font-family: var(--font-display);
		text-transform: uppercase;
	}
	.error {
		color: var(--accent-text);
	}
	.shake {
		animation: shake 0.4s;
	}
	@keyframes blink {
		50% {
			opacity: 0;
		}
	}
	@keyframes pop {
		from {
			transform: translateY(6px) scale(0.85);
			opacity: 0;
		}
	}
	@keyframes shake {
		20%,
		60% {
			transform: translateX(-6px);
		}
		40%,
		80% {
			transform: translateX(6px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.caret,
		.shake,
		.note {
			animation: none;
		}
	}
</style>

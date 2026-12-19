<script lang="ts">
	import { onMount } from 'svelte';
	import { FIVER_GUESSES, FIVER_LENGTH, scoreGuess, shareFiver, unsealWord, type Mark } from '@puzzlebox/engine';
	import Keyboard from '#lib/components/Keyboard.svelte';
	import Leaderboard from '#lib/components/Leaderboard.svelte';
	import LoadError from '#lib/components/LoadError.svelte';
	import Stats from '#lib/components/Stats.svelte';
	import { fetchPuzzle, fetchWords } from '#lib/api.ts';
	import { playDay } from '#lib/day.ts';
	import { pressesButton, releaseClicked, releaseFocus } from '#lib/keys.ts';
	import { shareText } from '#lib/share.ts';
	import { sheet } from '#lib/sheet.ts';
	import { recordResult } from '#lib/stats.ts';
	import { load, save } from '#lib/storage.ts';
	import { submitResult } from '#lib/sync.ts';

	interface Puzzle {
		date: string;
		number: number;
		sealed: string;
	}

	/** The marks in words, for screen readers. */
	const SAID: Record<Mark, string> = { hit: 'right spot', near: 'wrong spot', miss: 'not in the word' };
	const RANK: Record<Mark, number> = { miss: 0, near: 1, hit: 2 };
	const BUCKETS = ['1', '2', '3', '4', '5', '6', 'X'];

	const { archived } = playDay();
	let puzzle = $state<Puzzle | null>(null);
	let answer = $state('');
	let guesses = $state<string[]>([]);
	let current = $state('');
	let loadError = $state(false);
	let toast = $state('');
	let shaking = $state(false);
	let showResult = $state(false);
	/** Reads out a guess's marks once it's entered. */
	let spoken = $state('');
	let allowed: Set<string> | null = null;

	const marks = $derived(guesses.map((g) => scoreGuess(g, answer)));
	const solved = $derived(guesses.length > 0 && guesses[guesses.length - 1] === answer);
	const over = $derived(solved || guesses.length >= FIVER_GUESSES);
	const keyMarks = $derived.by(() => {
		const out: Record<string, Mark> = {};
		guesses.forEach((g, gi) =>
			g.split('').forEach((c, i) => {
				const m = marks[gi][i];
				if (!out[c] || RANK[m] > RANK[out[c]]) out[c] = m;
			})
		);
		return out;
	});

	onMount(start);

	async function start() {
		const { date } = playDay();
		fetchWords('fiver')
			.then((list) => (allowed = new Set(list)))
			.catch(() => {});
		try {
			const p = await fetchPuzzle<Puzzle>('fiver', date);
			answer = unsealWord(p.sealed, p.date);
			guesses = load<string[]>(`fiver:${p.date}`, []);
			puzzle = p;
			loadError = false;
			if (over) showResult = true;
		} catch {
			loadError = true;
		}
	}

	function flash(text: string, ms = 1600) {
		toast = text;
		setTimeout(() => {
			if (toast === text) toast = '';
		}, ms);
	}

	function reject(text: string) {
		flash(text);
		shaking = true;
		setTimeout(() => (shaking = false), 450);
	}

	function press(key: string) {
		if (!puzzle || over) return;
		if (key === 'enter') submit();
		else if (key === 'back') current = current.slice(0, -1);
		else if (/^[a-z]$/.test(key) && current.length < FIVER_LENGTH) current += key;
	}

	function submit() {
		if (!puzzle) return;
		if (current.length < FIVER_LENGTH) return reject('Not enough letters');
		if (allowed && !allowed.has(current)) return reject('Not in word list');
		guesses = [...guesses, current];
		current = '';
		save(`fiver:${puzzle.date}`, guesses);
		spoken = `Guess ${guesses.length}: ${[...guesses[guesses.length - 1]].map((c, i) => `${c.toUpperCase()}, ${SAID[marks[marks.length - 1][i]]}`).join('; ')}`;
		if (over) finish(puzzle.date);
	}

	function finish(date: string) {
		recordResult('fiver', date, { solved, bucket: solved ? String(guesses.length) : 'X' }, archived);
		if (!archived) submitResult('fiver', date, { guesses });
		const praise = ['Unreal!', 'Brilliant!', 'Lovely!', 'Nice!', 'Solid.', 'Phew!'];
		flash(solved ? praise[guesses.length - 1] : answer.toUpperCase(), 2200);
		setTimeout(() => (showResult = true), 1700);
	}

	function onKeydown(e: KeyboardEvent) {
		if (e.ctrlKey || e.metaKey || e.altKey || showResult) return;
		if (e.key === 'Enter') {
			if (!pressesButton(e)) press('enter');
		} else if (e.key === 'Backspace') press('back');
		else if (/^[a-zA-Z]$/.test(e.key)) {
			releaseFocus();
			press(e.key.toLowerCase());
		}
	}

	async function share() {
		if (!puzzle) return;
		const msg = await shareText(shareFiver(puzzle.number, guesses, answer));
		if (msg) flash(msg);
	}

	const rowLetters = (r: number) => (r < guesses.length ? guesses[r] : r === guesses.length ? current : '').padEnd(FIVER_LENGTH);
</script>

<svelte:window onkeydown={onKeydown} onclick={releaseClicked} />
<svelte:head><title>Fiver · Puzzlebox</title></svelte:head>

<div class="game">
	<div class="title">
		<h1>Fiver</h1>
		{#if puzzle}<span>#{puzzle.number}</span>{/if}
	</div>

	{#if loadError}
		<LoadError retry={start} />
	{:else}
		<div class="board" role="group" aria-label="Guesses">
			{#each Array(FIVER_GUESSES) as _, r (r)}
				<div class="guess" role="group" aria-label="Guess {r + 1} of {FIVER_GUESSES}{r < guesses.length ? '' : r === guesses.length && current ? ', not entered yet' : ', empty'}" class:shake={shaking && r === guesses.length}>
					{#each rowLetters(r).split('') as letter, i (i)}
						{@const mark = r < guesses.length ? marks[r][i] : ''}
						<span
							class="tile {mark}"
							class:filled={letter.trim()}
							style="--d: {i * 110}ms"
							role={letter.trim() ? 'img' : undefined}
							aria-label={letter.trim() ? `${letter.toUpperCase()}${mark && `, ${SAID[mark]}`}` : undefined}>{letter.trim()}</span
						>
					{/each}
				</div>
			{/each}
		</div>

		<p class="sr-only" aria-live="polite">{spoken}</p>

		<div class="controls">
			{#if over && !showResult}
				<button class="btn primary" onclick={() => (showResult = true)}>See results</button>
			{:else}
				<Keyboard marks={keyMarks} onkey={press} />
			{/if}
		</div>
	{/if}
</div>

{#if toast}<div class="toast" role="status">{toast}</div>{/if}

{#if showResult && puzzle}
	<div class="sheet-backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && (showResult = false)}>
		<div class="sheet" role="dialog" aria-modal="true" aria-label="Results" tabindex="-1" use:sheet={() => (showResult = false)}>
			<h2>{solved ? 'Solved!' : 'Out of guesses'}</h2>
			<p class="answer">The word was <strong>{answer.toUpperCase()}</strong>.</p>
			<Stats game="fiver" buckets={BUCKETS} highlight={solved ? String(guesses.length) : 'X'} />
			<Leaderboard game="fiver" date={puzzle.date} />
			<div class="actions">
				<button class="btn accent" onclick={share}>Share</button>
				<button class="btn" onclick={() => (showResult = false)}>Close</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.game {
		display: grid;
		gap: 1.25rem;
	}
	.title {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		justify-content: center;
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
	.board {
		display: grid;
		gap: 0.45rem;
		justify-content: center;
	}
	.guess {
		display: flex;
		gap: 0.45rem;
	}
	.tile {
		border-radius: var(--r-m);
		width: min(15vw, 3.6rem);
		aspect-ratio: 1;
		display: grid;
		place-items: center;
		font-family: var(--font-display);
		font-size: 1.7rem;
		font-weight: 700;
		text-transform: uppercase;
		border: 2px solid var(--border);
		background: var(--surface);
	}
	.tile.filled {
		border-color: var(--rule);
		animation: pop 0.1s ease-out;
	}
	.tile.hit,
	.tile.near,
	.tile.miss {
		animation: reveal 0.45s ease-out backwards;
		animation-delay: var(--d);
	}
	.tile.hit {
		background: var(--hit);
		border-color: var(--hit);
		color: var(--hit-text);
	}
	.tile.near {
		background: var(--near);
		border-color: var(--near-edge);
		border-style: var(--near-line);
		color: var(--near-text);
	}
	.tile.miss {
		background: var(--miss);
		border-color: var(--miss);
		color: var(--miss-text);
	}
	.shake {
		animation: shake 0.4s;
	}
	.controls {
		display: grid;
		justify-items: center;
	}
	.controls > :global(.kb) {
		width: 100%;
	}
	.answer {
		color: var(--muted);
		margin-top: -0.25rem;
	}
	.answer strong {
		font-family: var(--font-display);
		letter-spacing: 0.06em;
		color: var(--text);
	}
	h2 {
		margin: 0 0 0.5rem;
	}
	.actions {
		display: flex;
		gap: 0.75rem;
		justify-content: center;
		margin-top: 1.25rem;
	}
	@keyframes reveal {
		0% {
			transform: scaleY(0.1);
		}
		60% {
			transform: scaleY(1.06);
		}
		100% {
			transform: scale(1);
		}
	}
	@keyframes pop {
		from {
			transform: scale(0.9);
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
		.tile,
		.shake {
			animation: none !important;
		}
	}
</style>

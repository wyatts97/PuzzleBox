<script lang="ts">
	import { onMount } from 'svelte';
	import { flip } from 'svelte/animate';
	import {
		CLUSTERS_BUCKETS,
		CLUSTERS_GROUP,
		CLUSTERS_MISTAKES,
		matchGroup,
		oneAway,
		replayClusters,
		sameGuess,
		shareClusters,
		unsealWord,
		type ClusterGroup
	} from '@puzzlebox/engine';
	import Leaderboard from '#lib/components/Leaderboard.svelte';
	import Stats from '#lib/components/Stats.svelte';
	import { fetchPuzzle, prefetchTomorrow } from '#lib/api.ts';
	import { playDay } from '#lib/day.ts';
	import { shareText } from '#lib/share.ts';
	import { sheet } from '#lib/sheet.ts';
	import { recordResult } from '#lib/stats.ts';
	import { load, save } from '#lib/storage.ts';
	import { submitResult } from '#lib/sync.ts';

	interface Puzzle {
		date: string;
		number: number;
		words: string[];
		sealed: string;
	}

	const { archived } = playDay();
	let puzzle = $state<Puzzle | null>(null);
	let groups = $state<ClusterGroup[]>([]);
	let order = $state<string[]>([]);
	let guesses = $state<string[][]>([]);
	let picked = $state<string[]>([]);
	let loadError = $state('');
	let toast = $state('');
	/** Game messages take the place of the line above the board, so they never cover anything. */
	let note = $state('');
	let shaking = $state(false);
	let showResult = $state(false);
	let still = $state(false);

	const game = $derived(replayClusters(guesses, groups));
	const over = $derived(groups.length > 0 && (game.solved || game.mistakes >= CLUSTERS_MISTAKES));
	/** Found groups in the order they were found, then the missed ones once the game is over. */
	const shown = $derived([...game.found, ...(over ? groups.map((_, i) => i).filter((i) => !game.found.includes(i)) : [])]);
	const left = $derived(order.filter((w) => !shown.some((g) => groups[g].words.includes(w))));
	const bucket = $derived(game.solved ? String(game.mistakes) : 'X');

	onMount(async () => {
		still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const { date } = playDay();
		try {
			const p = await fetchPuzzle<Puzzle>('clusters', date);
			groups = JSON.parse(unsealWord(p.sealed, p.date));
			const saved = load<string[][]>(`clusters:${p.date}`, []);
			// Progress from a different board (the server's puzzle was replaced) can't be carried over.
			guesses = saved.every((g) => g.every((w) => p.words.includes(w))) ? saved : [];
			order = p.words;
			puzzle = p;
			if (over) showResult = true;
			if (!archived) prefetchTomorrow('clusters', date);
		} catch {
			loadError = 'Couldn’t load the puzzle. Check your connection and try again.';
		}
	});

	function flash(text: string, ms = 1800) {
		toast = text;
		setTimeout(() => {
			if (toast === text) toast = '';
		}, ms);
	}

	let noteTimer: ReturnType<typeof setTimeout> | undefined;
	function say(text: string, ms = 2200) {
		clearTimeout(noteTimer);
		note = text;
		noteTimer = setTimeout(() => (note = ''), ms);
	}

	function toggle(word: string) {
		if (over) return;
		note = '';
		if (picked.includes(word)) picked = picked.filter((w) => w !== word);
		else if (picked.length < CLUSTERS_GROUP) picked = [...picked, word];
	}

	function mix() {
		const next = order.slice();
		for (let i = next.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[next[i], next[j]] = [next[j], next[i]];
		}
		order = next;
	}

	function submit() {
		if (!puzzle || over || picked.length < CLUSTERS_GROUP) return;
		const guess = picked.slice();
		if (guesses.some((g) => sameGuess(g, guess))) return say('Already guessed');
		const hit = matchGroup(guess, groups) >= 0;
		const close = !hit && oneAway(guess, groups);
		guesses = [...guesses, guess];
		save(`clusters:${puzzle.date}`, guesses);
		if (hit) picked = [];
		else {
			shaking = true;
			setTimeout(() => (shaking = false), 450);
		}
		if (over) return finish(puzzle.date);
		if (!hit) say(close ? 'One away' : 'Not a group');
	}

	function finish(date: string) {
		picked = [];
		recordResult('clusters', date, { solved: game.solved, bucket }, archived);
		if (!archived) submitResult('clusters', date, { guesses });
		say(game.solved ? (game.mistakes ? 'Solved' : 'Perfect') : 'Out of guesses', 4000);
		setTimeout(() => (showResult = true), 1700);
	}

	async function share() {
		if (!puzzle) return;
		const msg = await shareText(shareClusters(puzzle.number, guesses, groups));
		if (msg) flash(msg);
	}

	/** Longest unbroken run of letters, which decides how big the word can be drawn. */
	const longest = (word: string) => Math.max(5, ...word.split(/[ -]/).map((s) => s.length));
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && !showResult && (picked = [])} />
<svelte:head><title>Clusters · Puzzlebox</title></svelte:head>

<div class="game">
	<div class="title">
		<h1>Clusters</h1>
		{#if puzzle}<span>#{puzzle.number}</span>{/if}
	</div>

	{#if loadError}
		<p class="error">{loadError}</p>
	{:else if puzzle}
		<p class="lead" aria-live="polite">{#if note}<span class="note">{note}</span>{:else}Find four groups of four.{/if}</p>

		<div class="board">
			{#each shown as g (g)}
				<section class="group t{groups[g].tier}" class:missed={!game.found.includes(g)}>
					<h2>{groups[g].title}</h2>
					<p>{groups[g].words.join(', ')}</p>
				</section>
			{/each}
			{#if left.length}
				<div class="words" class:shake={shaking}>
					{#each left as word (word)}
						<button
							class="word"
							class:picked={picked.includes(word)}
							aria-pressed={picked.includes(word)}
							style="--n: {longest(word)}"
							onclick={() => toggle(word)}
							animate:flip={{ duration: still ? 0 : 250 }}
						>
							<span>{word}</span>
						</button>
					{/each}
				</div>
			{/if}
		</div>

		{#if over}
			{#if !showResult}<button class="btn primary see" onclick={() => (showResult = true)}>See results</button>{/if}
		{:else}
			<div class="lives" role="img" aria-label="Mistakes left: {CLUSTERS_MISTAKES - game.mistakes}">
				<span>Mistakes left</span>
				{#each Array(CLUSTERS_MISTAKES) as _, i (i)}<i class:gone={i >= CLUSTERS_MISTAKES - game.mistakes}></i>{/each}
			</div>
			<div class="actions">
				<button class="btn" onclick={mix}>Shuffle</button>
				<button class="btn" disabled={!picked.length} onclick={() => (picked = [])}>Clear</button>
				<button class="btn accent" disabled={picked.length < CLUSTERS_GROUP} onclick={submit}>Submit</button>
			</div>
		{/if}
	{/if}
</div>

{#if toast}<div class="toast" role="status">{toast}</div>{/if}

{#if showResult && puzzle}
	<div class="sheet-backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && (showResult = false)}>
		<div class="sheet" role="dialog" aria-modal="true" aria-label="Results" tabindex="-1" use:sheet={() => (showResult = false)}>
			<h2>{game.solved ? (game.mistakes ? 'Solved.' : 'Perfect.') : 'Out of guesses.'}</h2>
			<p class="muted">
				{#if game.solved}
					{game.mistakes === 0 ? 'No mistakes' : game.mistakes === 1 ? '1 mistake' : `${game.mistakes} mistakes`}
				{:else}
					You found {game.found.length} of 4 groups. The rest are on the board.
				{/if}
			</p>
			<Stats game="clusters" buckets={CLUSTERS_BUCKETS} highlight={bucket} />
			<Leaderboard game="clusters" date={puzzle.date} />
			<div class="actions sheet-actions">
				<button class="btn accent" onclick={share}>Share</button>
				<button class="btn" onclick={() => (showResult = false)}>Close</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.game {
		display: grid;
		gap: 1rem;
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
	.lead,
	.error {
		margin: 0;
		text-align: center;
		color: var(--muted);
	}
	.error {
		color: var(--accent-text);
	}
	.lead {
		height: 1.9rem;
		line-height: 1.9rem;
	}
	.note {
		border-radius: var(--r-pill);
		display: inline-block;
		padding: 0 0.8rem;
		background: var(--text);
		color: var(--bg);
		font-family: var(--font-mono);
		font-size: 0.8rem;
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: var(--caps);
	}
	.board {
		display: grid;
		gap: 0.45rem;
		width: 100%;
		max-width: 30rem;
		margin: 0 auto;
	}
	.words {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.45rem;
	}
	.word {
		border-radius: var(--r-m);
		box-shadow: var(--sh-0);
		container-type: inline-size;
		height: 4.6rem;
		padding: 0 0.15rem;
		display: grid;
		place-items: center;
		border: 1.5px solid var(--outline);
		background: var(--surface);
		transition:
			background 0.1s,
			color 0.1s;
	}
	.word span {
		/* Sized so the longest part of the word always fits across the tile. */
		font-family: var(--font-display);
		font-size: min(1rem, calc(128cqw / var(--n)));
		font-weight: 700;
		line-height: 1.1;
		text-align: center;
		text-transform: uppercase;
	}
	.word.picked {
		background: var(--solid);
		color: var(--solid-text);
	}
	.group {
		border-radius: var(--r-m);
		box-shadow: var(--sh-0);
		height: 4.6rem;
		padding: 0 0.6rem;
		display: grid;
		align-content: center;
		gap: 0.15rem;
		text-align: center;
		border: 1.5px solid var(--outline);
		background: var(--surface);
		animation: land 0.3s ease-out;
	}
	.group h2 {
		margin: 0;
		font-size: 0.95rem;
	}
	.group p {
		margin: 0;
		font-size: 0.8rem;
		line-height: 1.25;
		text-transform: uppercase;
	}
	/* Easiest to hardest: paper, sand, red, ink. Same order as the squares in shared results. */
	.group.t2 {
		background: var(--border);
	}
	.group.t3 {
		background: var(--accent);
		color: #fff;
	}
	.group.t4 {
		background: var(--solid);
		color: var(--solid-text);
	}
	.group.missed {
		border-style: dashed;
		border-color: var(--rule);
	}
	.lives {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
		font-size: 0.85rem;
		color: var(--muted);
	}
	.lives i {
		border-radius: var(--r-round);
		width: 0.75rem;
		height: 0.75rem;
		background: var(--solid);
		border: 1.5px solid var(--solid);
	}
	.lives i.gone {
		background: transparent;
		border-color: var(--muted);
	}
	.actions {
		display: flex;
		gap: 0.6rem;
		justify-content: center;
	}
	.actions .btn {
		padding: 0 1rem;
	}
	.btn:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.sheet-actions {
		margin-top: 1.25rem;
	}
	.see {
		justify-self: center;
	}
	.muted {
		color: var(--muted);
		margin: 0.25rem 0 0;
	}
	.sheet h2 {
		margin: 0;
	}
	.shake {
		animation: shake 0.4s;
	}
	@keyframes land {
		from {
			transform: scale(0.96);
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
		.shake,
		.group {
			animation: none;
		}
	}
	/* Cozy Modern: green, peach, lilac, teal. */
	:global(:root[data-style='cozy']) .group.t1 {
		background: var(--t1);
	}
	:global(:root[data-style='cozy']) .group.t2 {
		background: var(--t0);
	}
	:global(:root[data-style='cozy']) .group.t3 {
		background: var(--t4);
		color: var(--text);
	}
</style>

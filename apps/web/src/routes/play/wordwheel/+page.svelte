<script lang="ts">
	import { onMount } from 'svelte';
	import {
		isPangram,
		shareWheel,
		shuffle,
		WHEEL_MIN,
		WHEEL_RANKS,
		wheelHash,
		wheelPoints,
		wheelRank,
		type WheelPublic
	} from '@puzzlebox/engine';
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

	type Puzzle = WheelPublic & { date: string; number: number };

	const { archived } = playDay();
	let puzzle = $state<Puzzle | null>(null);
	let outer = $state<string[]>([]);
	let found = $state<string[]>([]);
	let input = $state('');
	let loadError = $state('');
	let toast = $state('');
	/** Word feedback ("+3", "Not in word list"), shown in the entry line where the word was typed. */
	let note = $state<{ text: string; good: boolean; id: number } | null>(null);
	let shaking = $state(false);
	let showResult = $state(false);
	let showWords = $state(false);
	let hashes = new Set<string>();
	/** Less common words: they score, but don't count towards the total. */
	const bonus = $derived(new Set(puzzle?.bonus ?? []));
	const bonusFound = $derived(found.filter((w) => bonus.has(wheelHash(w, puzzle!.date))).length);

	const score = $derived(found.reduce((s, w) => s + wheelPoints(w), 0));
	const rank = $derived(puzzle ? wheelRank(score, puzzle.maxScore) : null);
	const sorted = $derived([...found].sort());

	onMount(async () => {
		const { date } = playDay();
		try {
			const p = await fetchPuzzle<Puzzle>('wordwheel', date);
			hashes = new Set(p.hashes);
			outer = p.outer;
			found = load<string[]>(`wordwheel:${p.date}`, []);
			puzzle = p;
			if (!archived) prefetchTomorrow('wordwheel', date);
		} catch {
			loadError = 'Couldn’t load the puzzle. Check your connection and try again.';
		}
	});

	function flash(text: string, ms = 1400) {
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
		input = '';
	}

	function submit() {
		if (!puzzle) return;
		const w = input;
		if (!w) return;
		if (w.length < WHEEL_MIN) return reject('Too short');
		if (!w.includes(puzzle.center)) return reject('Missing centre letter');
		if (w.split('').some((c) => c !== puzzle!.center && !outer.includes(c))) return reject('Bad letters');
		if (found.includes(w)) return reject('Already found');
		const hash = wheelHash(w, puzzle.date);
		if (!hashes.has(hash) && !bonus.has(hash)) return reject('Not in word list');

		const before = rank?.name;
		found = [...found, w];
		input = '';
		save(`wordwheel:${puzzle.date}`, found);
		const pts = wheelPoints(w);
		say(isPangram(w) ? `Pangram! +${pts}` : bonus.has(hash) ? `Bonus word +${pts}` : `+${pts}`, true);
		recordResult('wordwheel', puzzle.date, { solved: true, bucket: rank!.name }, archived);
		if (rank && rank.name !== before) setTimeout(() => !input && say(`Reached ${rank!.name}`, true, 1800), 1200);

		// Sent a moment later, so a run of words goes as one.
		if (!archived) submitResult('wordwheel', puzzle.date, { found }, 1500);
	}

	function press(key: string) {
		if (!puzzle) return;
		if (key === 'enter') submit();
		else if (key === 'back') input = input.slice(0, -1);
		else if (/^[a-z]$/.test(key) && input.length < 20) {
			note = null; // typing the next word replaces the feedback
			input += key;
		}
	}

	function onKeydown(e: KeyboardEvent) {
		if (e.ctrlKey || e.metaKey || e.altKey || showResult) return;
		if (e.key === 'Enter') {
			if (!pressesButton(e)) press('enter');
		} else if (e.key === 'Backspace') press('back');
		else if (e.key === ' ') {
			e.preventDefault();
			outer = shuffle(outer, Math.random);
		} else if (/^[a-zA-Z]$/.test(e.key)) {
			releaseFocus();
			press(e.key.toLowerCase());
		}
	}

	async function share() {
		if (!puzzle) return;
		const msg = await shareText(shareWheel(puzzle.number, found, puzzle, bonusFound));
		if (msg) flash(msg);
	}
</script>

<svelte:window onkeydown={onKeydown} onclick={releaseClicked} />
<svelte:head><title>Wordwheel · Puzzlebox</title></svelte:head>

<div class="game">
	<div class="title">
		<h1>Wordwheel</h1>
		{#if puzzle}<span>#{puzzle.number}</span>{/if}
	</div>

	{#if loadError}
		<p class="error">{loadError}</p>
	{:else if puzzle && rank}
		<button class="progress" onclick={() => (showResult = true)} aria-label="Rank and stats">
			<span class="rank">{rank.name}</span>
			<span class="track">
				{#each rank.thresholds as t, i (t.name)}
					<span class="stop" class:reached={i <= rank.index} style="left: {(i / (rank.thresholds.length - 1)) * 100}%"></span>
				{/each}
			</span>
			<span class="pts">{score}</span>
		</button>

		<button class="found" onclick={() => (showWords = !showWords)}>
			{#if showWords}
				<span class="list">
					{#each sorted as w (w)}<span class:pangram={isPangram(w)}>{w}</span>{/each}
				</span>
			{:else}
				<span class="summary">{found.length - bonusFound} of {puzzle.count} words{bonusFound ? ` + ${bonusFound} bonus` : ''} · {sorted.slice(-3).join(', ') || 'none yet'}</span>
			{/if}
		</button>

		<div class="entry" class:shake={shaking} aria-live="polite">
			{#if note && !input}
				{#key note.id}<span class="note" class:good={note.good}>{note.text}</span>{/key}
			{:else}
				{#each input.split('') as c, i (i)}<span class:center={c === puzzle.center} class:bad={c !== puzzle.center && !outer.includes(c)}>{c}</span>{/each}<span class="caret"></span>
			{/if}
		</div>

		<div class="wheel">
			<svg class="hex" aria-hidden="true" viewBox="0 0 100 100">
				<polygon points="50,12 82.9,31 82.9,69 50,88 17.1,69 17.1,31" />
				<path d="M50 50L50 12M50 50L82.9 31M50 50L82.9 69M50 50L50 88M50 50L17.1 69M50 50L17.1 31" class="spokes" />
			</svg>
			{#each outer as l, i (l)}
				<button class="letter" style="--a: {i * 60}deg" onclick={() => press(l)}>{l}</button>
			{/each}
			<button class="letter center" onclick={() => press(puzzle!.center)}>{puzzle.center}</button>
		</div>

		<div class="actions">
			<button class="btn" onclick={() => press('back')}>Delete</button>
			<button class="btn round" aria-label="Shuffle letters" onclick={() => (outer = shuffle(outer, Math.random))}>
				<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
					<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4" />
				</svg>
			</button>
			<button class="btn primary" onclick={() => press('enter')}>Enter</button>
		</div>
	{/if}
</div>

{#if toast}<div class="toast" role="status">{toast}</div>{/if}

{#if showResult && puzzle && rank}
	<div class="sheet-backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && (showResult = false)}>
		<div class="sheet" role="dialog" aria-modal="true" aria-label="Rank and stats" tabindex="-1" use:sheet={() => (showResult = false)}>
			<h2>{rank.name}</h2>
			<p class="muted">
				{score} {score === 1 ? 'point' : 'points'}.
				{#if rank.next}{rank.next.at - score} more for {rank.next.name}.{:else}Top rank!{/if}
			</p>
			<ul class="ranks">
				{#each rank.thresholds as t, i (t.name)}
					<li class:reached={i <= rank.index}><span>{t.name}</span><span>{t.at}</span></li>
				{/each}
			</ul>
			<Stats game="wordwheel" buckets={WHEEL_RANKS.map(([n]) => n)} highlight={rank.name} winLabel="Days %" />
			<Leaderboard game="wordwheel" date={puzzle.date} />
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
		gap: 1rem;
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
	}
	.title span,
	.muted {
		color: var(--muted);
	}
	.progress {
		width: 100%;
		display: grid;
		grid-template-columns: 6rem 1fr auto;
		align-items: center;
		gap: 0.75rem;
		background: none;
		border: none;
		padding: 0.25rem 0;
	}
	.rank {
		font-family: var(--font-display);
		font-weight: 700;
		font-size: 1.05rem;
		text-align: left;
	}
	.track {
		position: relative;
		height: 1.5px;
		background: var(--line);
	}
	.stop {
		border-radius: var(--r-round);
		position: absolute;
		top: 50%;
		width: 0.6rem;
		height: 0.6rem;
		border: 1.5px solid var(--rule);
		background: var(--bg);
		transform: translate(-50%, -50%);
	}
	.stop.reached {
		background: var(--accent);
		border-color: var(--accent);
	}
	.pts {
		border-radius: var(--r-pill);
		font-family: var(--font-mono);
		font-weight: 600;
		background: var(--solid);
		color: var(--solid-text);
		padding: 0.15rem 0.5rem;
		min-width: 2.2rem;
		text-align: center;
	}
	.found {
		border-radius: var(--r-m);
		box-shadow: var(--sh-0);
		width: 100%;
		text-align: left;
		background: var(--surface);
		border: 1.5px solid var(--outline);
		padding: 0.7rem 0.9rem;
		color: var(--muted);
	}
	.list {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem 0.9rem;
		color: var(--text);
		text-transform: capitalize;
	}
	.pangram {
		font-weight: 600;
		color: var(--accent-text);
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
	.entry .center {
		color: var(--accent-text);
	}
	.entry .bad {
		color: var(--muted);
		opacity: 0.55;
	}
	.note {
		border-radius: var(--r-pill);
		font-family: var(--font-mono);
		font-size: 0.9rem;
		font-weight: 600;
		letter-spacing: 0.04em;
		padding: 0.45rem 0.9rem;
		background: var(--text);
		color: var(--bg);
		box-shadow: var(--sh-3);
		animation: pop 0.18s ease-out;
	}
	.note.good {
		background: var(--accent);
		color: #fff;
		font-size: 1.05rem;
		box-shadow: var(--sh-good);
	}
	@keyframes pop {
		from {
			transform: translateY(6px) scale(0.85);
			opacity: 0;
		}
	}
	.caret {
		width: 3px;
		height: 2rem;
		background: var(--accent);
		margin-left: 3px;
		animation: blink 1s steps(1) infinite;
	}
	.wheel {
		--r: min(30vw, 7.25rem);
		--size: min(19vw, 4.6rem);
		position: relative;
		width: calc(var(--r) * 2 + var(--size));
		aspect-ratio: 1;
	}
	/* The hexagon's corners sit on the letter centres: r / (2r + size) is about 38% at every width. */
	.hex {
		position: absolute;
		inset: 0;
		fill: none;
		stroke: var(--border);
		stroke-width: 0.6;
	}
	.spokes {
		stroke-dasharray: 1.6 1.6;
	}
	.letter {
		border-radius: var(--r-round);
		position: absolute;
		top: 50%;
		left: 50%;
		width: var(--size);
		aspect-ratio: 1;
		margin: calc(var(--size) / -2) 0 0 calc(var(--size) / -2);
		padding: 0;
		border: 1.5px solid var(--outline);
		background: var(--surface);
		box-shadow: var(--sh-3);
		font-family: var(--font-display);
		font-size: 1.8rem;
		font-weight: 700;
		text-transform: uppercase;
		transform: rotate(var(--a)) translateY(calc(var(--r) * -1)) rotate(calc(var(--a) * -1));
		transition: transform 0.25s ease;
	}
	.letter:active {
		box-shadow: var(--sh-1);
		margin: calc(var(--size) / -2 + 2px) 0 0 calc(var(--size) / -2 + 2px);
	}
	.letter.center {
		background: var(--accent);
		border-color: var(--accent);
		color: #fff;
		transform: none;
	}
	.actions,
	.sheet-actions {
		display: flex;
		gap: 0.75rem;
		justify-content: center;
		align-items: center;
	}
	.sheet-actions {
		margin-top: 1.25rem;
	}
	.round {
		width: 2.9rem;
		padding: 0;
		display: grid;
		place-items: center;
	}
	.round svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: var(--cap);
	}
	.ranks {
		list-style: none;
		padding: 0;
		margin: 0.5rem 0 1rem;
		display: grid;
	}
	.ranks li {
		display: flex;
		justify-content: space-between;
		color: var(--muted);
		padding: 0.4rem 0.2rem;
		border-bottom: 1px solid var(--border);
	}
	.ranks li span:last-child {
		font-family: var(--font-mono);
	}
	.ranks li.reached {
		color: var(--text);
		font-weight: 600;
	}
	h2 {
		margin: 0 0 0.25rem;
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
		.letter {
			transition: none;
		}
	}
	.summary {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>

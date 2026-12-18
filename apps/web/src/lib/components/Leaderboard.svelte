<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { fetchLeaderboard, type BoardRow } from '#lib/api.ts';
	import { longDate, playDay } from '#lib/day.ts';
	import type { Period } from '#lib/standings.ts';
	import { SYNCED_EVENT } from '#lib/sync.ts';
	import Segmented from './Segmented.svelte';
	import Standings from './Standings.svelte';

	let {
		game,
		date,
		unit = 'pts',
		value
	}: { game: string; date: string; unit?: string; value?: Snippet<[BoardRow]> } = $props();

	let rows = $state<BoardRow[] | null>(null);
	let failed = $state(false);
	let period = $state<Period>('day');
	const { archived } = playDay();

	async function refresh() {
		try {
			rows = await fetchLeaderboard(game, date);
			failed = false;
		} catch {
			failed = true;
		}
	}

	onMount(() => {
		void refresh();
		window.addEventListener(SYNCED_EVENT, refresh);
		return () => window.removeEventListener(SYNCED_EVENT, refresh);
	});
</script>

<section>
	{#if archived}
		<h3>Leaderboard for {longDate(date)}</h3>
	{:else}
		<h3>Leaderboard</h3>
		<div class="tabs">
			<Segmented bind:value={period} label="Period" options={[['day', 'Today'], ['week', 'This week'], ['all', 'All time']]} />
		</div>
	{/if}
	{#if period !== 'day'}
		<Standings {period} {date} {game} />
	{:else if failed}
		<p class="muted">Leaderboard unavailable offline.</p>
	{:else if rows === null}
		<p class="muted">Loading…</p>
	{:else if rows.length === 0}
		<p class="muted">No one has finished yet.</p>
	{:else}
		<ol>
			{#each rows as r, i (i)}
				<li class:me={r.me}>
					<span class="pos">{i + 1}</span>
					<span class="name">{r.name}</span>
					<span class="score">{#if value}{@render value(r)}{:else}{r.score} {unit}{/if}</span>
				</li>
			{/each}
		</ol>
	{/if}
</section>

<style>
	h3 {
		font-size: 1rem;
		margin: 1.5rem 0 0.5rem;
	}
	.tabs {
		margin-bottom: 0.6rem;
	}
	ol {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: 0.25rem;
	}
	li {
		display: grid;
		grid-template-columns: 1.5rem 1fr auto;
		align-items: center;
		gap: 0.5rem;
		padding: 0.45rem 0.6rem;
		border-bottom: 1px solid var(--border);
	}
	li.me {
		border-radius: var(--r-s);
		box-shadow: var(--sh-0);
		background: var(--surface);
		border: 1.5px solid var(--outline);
		font-weight: 600;
	}
	.name {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.pos,
	.score {
		font-family: var(--font-mono);
	}
	.pos,
	.muted {
		color: var(--muted);
	}
</style>

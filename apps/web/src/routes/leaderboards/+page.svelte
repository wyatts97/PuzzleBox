<script lang="ts">
	import { onMount } from 'svelte';
	import { localDate } from '@puzzlebox/engine';
	import Segmented from '#lib/components/Segmented.svelte';
	import Standings from '#lib/components/Standings.svelte';
	import { GAMES } from '#lib/games.ts';
	import { PLACE_POINTS, type Period } from '#lib/standings.ts';

	let period = $state<Period>('week');
	let game = $state('');
	// Set in the browser: the page is prerendered at build time, when "today" means something else.
	let date = $state('');
	onMount(() => (date = localDate()));
</script>

<svelte:head><title>Leaderboards · Puzzlebox</title></svelte:head>

<h1>Leaderboards</h1>

<div class="filters">
	<Segmented bind:value={period} label="Period" options={[['day', 'Today'], ['week', 'This week'], ['all', 'All time']]} />
	<select bind:value={game} aria-label="Game">
		<option value="">All games</option>
		{#each GAMES.filter((g) => g.ready) as g (g.id)}<option value={g.id}>{g.name}</option>{/each}
	</select>
</div>

{#if date}<Standings {period} {date} game={game || undefined} />{/if}

<p class="how">
	Every daily puzzle gives {PLACE_POINTS[0]} points for first place, {PLACE_POINTS[1]} for second and {PLACE_POINTS[2]} for third. Anyone else who solves it
	gets {PLACE_POINTS[3]}. Easy, medium and hard count separately. Weeks start on Monday.
</p>

<style>
	h1 {
		margin: 0.5rem 0 1rem;
		font-size: 2rem;
	}
	.filters {
		display: grid;
		gap: 0.75rem;
		margin-bottom: 1rem;
	}
	select {
		min-height: 2.9rem;
		padding: 0 0.8rem;
		border: 1.5px solid var(--line);
		border-radius: var(--r-m);
		background: var(--surface);
		color: var(--text);
		font: inherit;
	}
	.how {
		margin-top: 1.25rem;
		font-size: 0.85rem;
		line-height: 1.5;
		color: var(--muted);
	}
</style>

<script lang="ts">
	import { playDay } from '#lib/day.ts';
	import { getStats } from '#lib/stats.ts';

	let {
		game,
		buckets,
		highlight = '',
		winLabel = 'Win %'
	}: { game: string; buckets: string[]; highlight?: string; winLabel?: string } = $props();

	const { archived } = playDay();
	const s = $derived(getStats(game));
	const most = $derived(Math.max(1, ...buckets.map((b) => s.dist[b] ?? 0)));
</script>

{#if archived}
	<p class="archived">From the archive, so this doesn’t change your streak, your stats or the leaderboards.</p>
{:else}
	<div class="numbers">
		<div><strong>{s.played}</strong><span>Played</span></div>
		<div><strong>{s.played ? Math.round((s.wins / s.played) * 100) : 0}</strong><span>{winLabel}</span></div>
		<div><strong>{s.streak}</strong><span>Streak</span></div>
		<div><strong>{s.maxStreak}</strong><span>Best streak</span></div>
	</div>

	<div class="dist">
		{#each buckets as b (b)}
			<div class="bar-row">
				<span class="label">{b}</span>
				<span class="bar" class:hl={b === highlight} style="width: {Math.max(8, ((s.dist[b] ?? 0) / most) * 100)}%">
					{s.dist[b] ?? 0}
				</span>
			</div>
		{/each}
	</div>
{/if}

<style>
	.archived {
		color: var(--muted);
	}
	.numbers {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		text-align: center;
		margin: 0.75rem 0 1rem;
		padding: 0.6rem 0;
		border-block: 1.5px solid var(--line);
	}
	.numbers strong {
		display: block;
		font-family: var(--font-display);
		font-size: 1.75rem;
	}
	.numbers span {
		font-family: var(--font-mono);
		font-size: 0.625rem;
		text-transform: var(--caps);
		color: var(--muted);
	}
	.dist {
		display: grid;
		gap: 0.3rem;
	}
	.bar-row {
		display: grid;
		grid-template-columns: 5.5rem 1fr;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.85rem;
	}
	.label {
		text-align: right;
		color: var(--muted);
	}
	.bar {
		border-radius: var(--r-s);
		background: var(--miss);
		color: var(--text);
		text-align: right;
		padding: 0.1rem 0.45rem;
		font-family: var(--font-mono);
		font-weight: 600;
		min-width: 1.6rem;
	}
	.bar.hl {
		background: var(--accent);
		color: #fff;
	}
</style>

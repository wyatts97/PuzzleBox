<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { fetchLeaderboard, type BoardRow } from '#lib/api.ts';
	import { getPlayer } from '#lib/player.ts';
	import { SYNCED_EVENT } from '#lib/sync.ts';

	let {
		game,
		date,
		unit = 'pts',
		value
	}: { game: string; date: string; unit?: string; value?: Snippet<[BoardRow]> } = $props();

	let rows = $state<BoardRow[] | null>(null);
	let failed = $state(false);
	let me = $state('');

	async function refresh() {
		try {
			rows = await fetchLeaderboard(game, date);
			failed = false;
		} catch {
			failed = true;
		}
	}

	onMount(() => {
		me = getPlayer().id;
		void refresh();
		window.addEventListener(SYNCED_EVENT, refresh);
		return () => window.removeEventListener(SYNCED_EVENT, refresh);
	});
</script>

<section>
	<h3>Today’s leaderboard</h3>
	{#if failed}
		<p class="muted">Leaderboard unavailable offline.</p>
	{:else if rows === null}
		<p class="muted">Loading…</p>
	{:else if rows.length === 0}
		<p class="muted">No one has finished yet.</p>
	{:else}
		<ol>
			{#each rows as r, i (r.id)}
				<li class:me={r.id === me}>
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
	.pos,
	.score {
		font-family: var(--font-mono);
	}
	.pos,
	.muted {
		color: var(--muted);
	}
</style>

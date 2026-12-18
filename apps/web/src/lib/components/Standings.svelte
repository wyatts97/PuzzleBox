<script lang="ts">
	import { fetchStandings, type StandingRow } from '#lib/api.ts';
	import type { Period } from '#lib/standings.ts';
	import { SYNCED_EVENT } from '#lib/sync.ts';

	/** Points over a day, a week or all time. Without `game`, every game counts. */
	let { period, date, game }: { period: Period; date: string; game?: string } = $props();

	let rows = $state<StandingRow[] | null>(null);
	let failed = $state(false);
	let asked = 0;

	async function refresh() {
		const n = ++asked;
		try {
			const got = await fetchStandings(period, date, game);
			if (n !== asked) return; // switched again while loading
			rows = got;
			failed = false;
		} catch {
			if (n === asked) failed = true;
		}
	}

	$effect(() => {
		void refresh();
		window.addEventListener(SYNCED_EVENT, refresh);
		return () => window.removeEventListener(SYNCED_EVENT, refresh);
	});

	/** Level scores share a place, as in sport: 1, 2, 2, 4. */
	const places = $derived(rows?.map((r) => rows!.findIndex((x) => x.points === r.points) + 1) ?? []);
	const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
</script>

{#if failed}
	<p class="muted">Leaderboard unavailable offline.</p>
{:else if rows === null}
	<p class="muted">Loading…</p>
{:else if rows.length === 0}
	<p class="muted">No one has finished yet.</p>
{:else}
	<ol>
		{#each rows as r, i (i)}
			<li class:me={r.me}>
				<span class="pos">{places[i]}</span>
				<span class="name">
					{r.name}
					<small>{count(r.wins, 'win', 'wins')} from {count(r.played, 'puzzle', 'puzzles')}</small>
				</span>
				<span class="score">{r.points} pts</span>
			</li>
		{/each}
	</ol>
{/if}

<style>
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
	small {
		display: block;
		font-size: 0.75rem;
		font-weight: 400;
		color: var(--muted);
	}
</style>

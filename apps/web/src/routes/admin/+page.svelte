<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { adminPost, gameName, messageOf, shortDay } from '#lib/admin.ts';
	import GameIcon from '#lib/components/GameIcon.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let error = $state('');

	/** The other games only send a result once they're solved, so a share of solved ones would always be all of them. */
	const CAN_LOSE = ['fiver', 'clusters'];
	const names = $derived(new Map(data.games.map((g) => [g.id, gameName(g)])));
	const when = (at: Date) => at.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

	function did(entry: (typeof data.log)[number]): string {
		const { game = '', date = '' } = entry.detail;
		const which = `${names.get(game) ?? game} for ${date && shortDay(date)}`;
		switch (entry.action) {
			case 'sign-in':
				return 'Signed in';
			case 'sign-in-locked':
				return 'Sign-in locked for 15 minutes after 10 tries';
			case 'top-up':
				return 'Asked for missing puzzles to be made';
			case 'make':
				return `Made ${which}`;
			case 'swap':
				return `Swapped ${which}`;
			case 'replace':
				return `Swapped ${which} while it was out`;
		}
	}

	// Keep up while puzzles are being made.
	$effect(() => {
		if (!data.topUp.running) return;
		const timer = setTimeout(() => void invalidateAll(), 2000);
		return () => clearTimeout(timer);
	});

	async function make() {
		error = '';
		try {
			await adminPost('top-up');
			await invalidateAll();
		} catch (err) {
			error = messageOf(err);
		}
	}
</script>

<h1>Dashboard</h1>

<section class="alerts" aria-label="Needs attention">
	{#if data.topUp.running}
		<div class="alert box" role="status">
			<Icon name="rotate" />
			<p><strong>Puzzles are being made.</strong> {data.missing} left to go. Everyone can keep playing meanwhile.</p>
		</div>
	{:else if data.missing}
		<div class="alert box bad">
			<Icon name="alert" />
			<p>
				<strong>{data.missing} {data.missing === 1 ? 'puzzle is' : 'puzzles are'} missing</strong> between today and {shortDay(data.wanted)}.
				{#if data.topUp.error}The last try stopped with: <span class="mono">{data.topUp.error}</span>{/if}
			</p>
			<button class="btn primary" onclick={make}>Make them now</button>
		</div>
	{:else if data.topUp.error}
		<div class="alert box bad">
			<Icon name="alert" />
			<p><strong>The last check for missing puzzles stopped early:</strong> <span class="mono">{data.topUp.error}</span></p>
			<button class="btn" onclick={make}>Try again</button>
		</div>
	{/if}
	{#if data.knownSecret}
		<div class="alert box bad">
			<Icon name="alert" />
			<p>
				<strong>Your puzzles can be predicted.</strong> <span class="mono">PUZZLE_SECRET</span> still has its example value, so anyone can work out the
				answers. Change it in your settings file. Puzzles already made stay the same.
			</p>
		</div>
	{/if}
	<p class="error" role="alert">{error}</p>
</section>

<dl class="tiles">
	<div class="box">
		<dt>Players today</dt>
		<dd>{data.people.today}</dd>
	</div>
	<div class="box">
		<dt>Players this week</dt>
		<dd>{data.people.week}</dd>
	</div>
	<div class="box">
		<dt>Players ever</dt>
		<dd>{data.people.total}</dd>
	</div>
	<div class="box">
		<dt>Puzzles ready until</dt>
		<dd class="date">{data.readyUntil ? shortDay(data.readyUntil) : 'Today isn’t complete'}</dd>
	</div>
</dl>

<div class="cols">
	<section>
		<h2>Games this week</h2>
		<table>
			<thead>
				<tr><th scope="col">Game</th><th scope="col">Today</th><th scope="col">Week</th><th scope="col">Solved</th></tr>
			</thead>
			<tbody>
				{#each data.games as g (g.id)}
					<tr>
						<th scope="row">
							<a href="/admin/puzzles/{g.id}/{data.today}"><GameIcon id={g.id.split('-')[0]} size={22} />{gameName(g)}</a>
						</th>
						<td>{g.today}</td>
						<td>{g.week}</td>
						<td>{CAN_LOSE.includes(g.id) && g.week ? `${Math.round((g.solved / g.week) * 100)}%` : '–'}</td>
					</tr>
				{/each}
			</tbody>
		</table>
		<p class="fine">Counts finished games since Monday. Only Fiver and Clusters can be lost. The others send a result once there’s a score.</p>
	</section>

	<section>
		<h2>Admin activity</h2>
		<ul class="log">
			{#each data.log as entry (entry.id)}
				<li><span>{did(entry)}</span><time datetime={entry.at.toISOString()}>{when(entry.at)}</time></li>
			{/each}
		</ul>
	</section>
</div>

<style>
	h1 {
		margin: 0 0 1rem;
	}
	h2 {
		margin: 0 0 0.5rem;
		font-size: 1.1rem;
	}
	.alerts {
		display: grid;
		gap: 0.75rem;
	}
	.alert {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		padding: 0.8rem 0.9rem;
	}
	.alert.bad {
		border-color: var(--accent-text);
	}
	.alert.bad > :global(svg) {
		color: var(--accent-text);
	}
	.alert p {
		flex: 1 1 14rem;
		margin: 0;
		font-size: 0.9rem;
		line-height: 1.45;
		overflow-wrap: anywhere;
	}
	.error {
		margin: 0;
		color: var(--accent-text);
	}
	.tiles {
		margin: 0 0 1.75rem;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem;
	}
	.tiles div {
		padding: 0.8rem 0.9rem;
		display: grid;
		align-content: space-between;
		gap: 0.3rem;
		box-shadow: var(--sh-2);
	}
	dt {
		font-size: 0.8rem;
		color: var(--muted);
	}
	dd {
		margin: 0;
		font-family: var(--font-display);
		font-size: 1.9rem;
		font-weight: 700;
		line-height: 1.1;
	}
	dd.date {
		font-size: 1.25rem;
	}
	.cols {
		display: grid;
		gap: 2rem;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.95rem;
	}
	th,
	td {
		padding: 0;
		border-bottom: 1px solid var(--border);
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	th:first-child {
		text-align: left;
	}
	thead th {
		padding-bottom: 0.4rem;
		font-size: 0.8rem;
		font-weight: 500;
		color: var(--muted);
	}
	tbody th a {
		min-height: 2.75rem;
		display: flex;
		align-items: center;
		gap: 0.6rem;
		color: var(--text);
		font-weight: 600;
		text-decoration: none;
		--icon-accent: var(--accent);
	}
	tbody th a:hover {
		text-decoration: underline;
	}
	.fine {
		margin: 0.6rem 0 0;
		font-size: 0.8rem;
		line-height: 1.45;
		color: var(--muted);
	}
	.log {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.log li {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.7rem 0;
		border-bottom: 1px solid var(--border);
		font-size: 0.9rem;
	}
	time {
		flex: none;
		color: var(--muted);
	}
	@media (min-width: 900px) {
		.tiles {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
		.cols {
			grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
			gap: 3rem;
		}
	}
</style>

<script lang="ts">
	import { addDays } from '@puzzlebox/engine';
	import { gameName, shortDay } from '#lib/admin.ts';
	import Icon from '#lib/components/Icon.svelte';
	import { longDate } from '#lib/day.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	type Cell = (typeof data.rows)[number]['cells'][number];

	const says = (c: Cell) =>
		[c.made ? (c.swapped ? 'ready, swapped' : 'ready') : 'not made yet', c.plays && `${c.plays} played`].filter(Boolean).join(', ');
</script>

<header>
	<h1>Puzzles</h1>
	<div class="pager">
		{#if data.previous}<a class="btn" href="?from={data.previous}" aria-label="Earlier"><Icon name="chevron-left" /></a>{/if}
		<a class="btn" href="/admin/puzzles">Now</a>
		{#if data.next}<a class="btn" href="?from={data.next}" aria-label="Later"><Icon name="chevron-right" /></a>{/if}
	</div>
</header>

<!-- It scrolls sideways on a phone, so it needs to be reachable with the keyboard. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="scroll box" role="region" aria-label="Puzzles by day" tabindex="0">
	<table>
		<thead>
			<tr>
				<th scope="col">Game</th>
				{#each data.dates as d (d)}
					<th scope="col" class:today={d === data.today} class:over={d < data.today}>
						<span>{d === data.today ? 'Today' : longDate(d, { weekday: 'short' })}</span>
						{longDate(d, { month: 'short', day: 'numeric' })}
					</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each data.rows as row (row.id)}
				<tr>
					<th scope="row">{row.name}{#if row.level}<small>{row.level}</small>{/if}</th>
					{#each row.cells as c (c.date)}
						<td class:today={c.date === data.today} class:over={c.date < data.today}>
							<a href="/admin/puzzles/{row.id}/{c.date}" class:missing={!c.made} aria-label="{gameName(row)}, {shortDay(c.date)}: {says(c)}">
								{#if c.plays}<b>{c.plays}</b>{/if}
								{#if c.swapped}<Icon name="rotate" size={16} />{:else if c.made && !c.plays}<Icon name="check" size={16} />{:else if !c.made}–{/if}
							</a>
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<ul class="key">
	<li><Icon name="check" size={16} /> Ready</li>
	<li><Icon name="rotate" size={16} /> Swapped for a new one</li>
	<li><b>3</b> People who played it</li>
	<li><span>–</span> Not made yet</li>
</ul>
<p class="fine">
	Open a puzzle to preview or swap it. You can swap freely from {shortDay(addDays(data.today, 2))}. Today’s and tomorrow’s may already be on people’s phones,
	and past days can’t change.
</p>

<style>
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 1rem;
	}
	h1 {
		margin: 0;
	}
	.pager {
		display: flex;
		gap: 0.5rem;
	}
	.pager .btn {
		display: inline-flex;
		align-items: center;
		padding: 0 0.8rem;
		color: var(--text);
		text-decoration: none;
	}
	.scroll {
		overflow-x: auto;
		box-shadow: var(--sh-4);
	}
	table {
		border-collapse: separate;
		border-spacing: 0;
		width: 100%;
		font-size: 0.85rem;
	}
	th,
	td {
		padding: 0;
		border-bottom: 1px solid var(--border);
		text-align: center;
		white-space: nowrap;
	}
	tbody tr:last-child > * {
		border-bottom: 0;
	}
	thead th {
		padding: 0.5rem 0.25rem;
		font-size: 0.75rem;
		font-weight: 600;
	}
	thead th span {
		display: block;
		font-weight: 500;
		color: var(--muted);
	}
	th:first-child {
		position: sticky;
		left: 0;
		z-index: 1;
		padding: 0 0.7rem;
		background: var(--surface);
		border-right: 1.5px solid var(--line);
		text-align: left;
	}
	small {
		display: block;
		font-size: 0.75rem;
		font-weight: 400;
		color: var(--muted);
	}
	.today {
		background: color-mix(in srgb, var(--accent) 12%, var(--surface));
	}
	td a {
		min-width: 2.75rem;
		height: 2.75rem;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
		color: var(--text);
		text-decoration: none;
	}
	td a:hover {
		background: var(--solid);
		color: var(--solid-text);
	}
	td a:focus-visible {
		outline-offset: -3px;
	}
	.over a:not(:hover),
	.missing:not(:hover) {
		color: var(--muted);
	}
	.key {
		list-style: none;
		margin: 1rem 0 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 1.25rem;
		font-size: 0.85rem;
	}
	.key li {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
	}
	.fine {
		max-width: 40rem;
		margin: 0.6rem 0 0;
		font-size: 0.85rem;
		line-height: 1.5;
		color: var(--muted);
	}
</style>

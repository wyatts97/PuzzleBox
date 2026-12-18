<script lang="ts">
	import { onMount } from 'svelte';
	import { localDate } from '@puzzlebox/engine';
	import GameIcon from '#lib/components/GameIcon.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { GAMES, LEVELLED } from '#lib/games.ts';
	import { getPlayer } from '#lib/player.ts';
	import { getHistory, getStats } from '#lib/stats.ts';

	const ready = GAMES.filter((g) => g.ready);
	const soon = GAMES.filter((g) => !g.ready);

	let status = $state<Record<string, string>>({});
	let streak = $state(0);
	let played = $state(0);
	// All set in the browser: the page is prerendered at build time, when "today" means something else.
	let dateLabel = $state(' ');
	let greeting = $state('Hello');
	let name = $state('');

	onMount(() => {
		const now = new Date();
		dateLabel = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
		const h = now.getHours();
		greeting = h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
		const player = getPlayer().name;
		// Skip the auto-generated "Player AB12" names; they read oddly in a greeting.
		name = /^Player [0-9A-F]{4}$/.test(player) ? '' : player;

		const today = localDate();
		for (const g of ready) {
			const levels = LEVELLED[g.id];
			if (levels) {
				const done = levels.filter((id) => getHistory(id)[today]?.solved);
				const tried = levels.some((id) => getHistory(id)[today]);
				if (tried) played++;
				status[g.id] = !done.length
					? tried
						? 'Missed today'
						: 'Play today'
					: done.length === levels.length
						? 'Solved all three'
						: `Solved · ${done.map((id) => id.slice(g.id.length + 1)).join(', ')}`;
				for (const id of levels) streak = Math.max(streak, getStats(id, today).streak);
				continue;
			}
			const day = getHistory(g.id)[today];
			if (day) played++;
			status[g.id] = !day
				? 'Play today'
				: g.id === 'fiver'
					? day.solved
						? `Solved in ${day.bucket}`
						: 'Missed today'
					: g.id === 'foursides'
						? `Solved in ${day.bucket} words`
						: g.id === 'clusters'
							? day.solved
								? day.bucket === '0'
									? 'Solved · perfect'
									: `Solved · ${day.bucket} ${day.bucket === '1' ? 'mistake' : 'mistakes'}`
								: 'Missed today'
							: g.id === 'pocket' || g.id === 'weave'
								? `Solved · ${day.bucket}`
								: day.bucket;
			streak = Math.max(streak, getStats(g.id, today).streak);
		}
	});
</script>

<svelte:head><title>Puzzlebox</title></svelte:head>

<section class="hello">
	<p class="mono date">{dateLabel}</p>
	<h1>
		{greeting}{#if name},
			<span class="serif name">{name}</span>{:else}.{/if}
	</h1>
	<div class="chips">
		{#if streak}
			<span class="box mono chip">
				<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24">
					<path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-5 5-5 8-1-1-2-2-2-4-2 2-2 5-2 8 0 4 3 7 7 7z" />
				</svg>
				{streak}-day streak
			</span>
		{/if}
		<span class="box mono chip">{played}/{ready.length} played</span>
	</div>
	<nav class="links" aria-label="More">
		<a class="box lift" href="/leaderboards"><Icon name="trophy" size="1.25rem" />Leaderboards</a>
		<a class="box lift" href="/archive"><Icon name="calendar" size="1.25rem" />Archive</a>
	</nav>
</section>

<section>
	<h2>Today’s puzzles</h2>
	<ul class="ready">
		{#each ready as g, i (g.id)}
			<li>
				<a class="card lift" class:box={i % 2 === 0} class:feature={i % 2 === 1} style="--tint: var(--t{i % 6}); --deep: var(--d{i % 6})" href="/play/{g.id}">
					<span class="badge"><GameIcon id={g.id} size={28} /></span>
					<strong class="serif">{g.name}</strong>
					<span class="blurb">{g.blurb}</span>
					<span class="mono status">{status[g.id] ?? 'Play today'} <Icon name="arrow-right" size="1.1em" /></span>
				</a>
			</li>
		{/each}
	</ul>
</section>

{#if soon.length}
	<section>
		<h2>Coming soon</h2>
		<ul class="soon">
			{#each soon as g (g.id)}
				<li class="box">
					<span class="top"><GameIcon id={g.id} /><span class="mono tag">Soon</span></span>
					<strong>{g.name}</strong>
					<span class="short">{g.short}</span>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	section + section {
		margin-top: 1.75rem;
	}
	.date {
		margin: 0 0 0.4rem;
		font-size: 0.75rem;
		letter-spacing: 0.06em;
		text-transform: var(--caps);
		color: var(--muted);
	}
	h1 {
		margin: 0;
		font-size: 2rem;
		line-height: 1.1;
		letter-spacing: -0.02em;
	}
	.name {
		font-style: italic;
		font-size: 2.15rem;
		letter-spacing: 0;
		color: var(--accent-text);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 0.9rem;
	}
	.chip {
		border-radius: var(--r-pill);
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.35rem 0.65rem;
		font-size: 0.75rem;
		font-weight: 600;
		text-transform: var(--caps);
	}
	.chip svg {
		fill: none;
		stroke: var(--accent-text);
		stroke-width: 2.4;
	}
	.links {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.9rem;
		margin-top: 1.1rem;
	}
	.links a {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		min-height: 2.9rem;
		color: var(--text);
		font-family: var(--font-display);
		font-weight: 700;
		text-decoration: none;
	}
	h2 {
		font-size: 1.1rem;
		margin: 0 0 0.75rem;
	}
	ul {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.ready {
		gap: 0.9rem;
	}
	.ready li {
		display: grid;
	}
	/* An odd one out at the end spans the row. */
	.ready li:last-child:nth-child(odd) {
		grid-column: span 2;
	}
	.ready li:last-child:nth-child(odd) .card {
		min-height: 0;
	}
	.card {
		border-radius: var(--r-l);
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		padding: 1rem;
		min-height: 13rem;
		color: var(--text);
		text-decoration: none;
	}
	.card.feature {
		background: var(--feature);
		border: 1.5px solid var(--outline);
		color: #fff;
	}
	.badge {
		border-radius: var(--r-m);
		width: 2.75rem;
		height: 2.75rem;
		display: grid;
		place-items: center;
		background: var(--solid);
		color: var(--solid-text);
		--icon-accent: var(--accent);
	}
	.feature .badge {
		background: none;
		border: 1.5px solid #fff;
		color: #fff;
	}
	.card strong {
		/* Shrinks on narrow phones, where "Wordwheel" would push its card past the column. */
		font-size: min(1.75rem, 6.5vw);
		line-height: 1;
	}
	.blurb {
		font-size: 0.85rem;
		line-height: 1.4;
		color: var(--muted);
	}
	.feature .blurb {
		color: rgb(255 255 255 / 0.88);
	}
	.status {
		margin-top: auto;
		padding-top: 0.5rem;
		border-top: 1.5px solid var(--line);
		font-size: 0.7rem;
		font-weight: 600;
		text-transform: var(--caps);
	}
	.feature .status {
		border-color: rgb(255 255 255 / 0.6);
	}
	.soon {
		gap: 0.6rem;
	}
	.soon li {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		padding: 0.75rem;
	}
	.soon li:last-child:nth-child(odd) {
		grid-column: span 2;
	}
	.top {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
	}
	.tag {
		font-size: 0.625rem;
		text-transform: var(--caps);
		color: var(--muted);
	}
	.soon strong {
		font-family: var(--font-display);
		font-size: 1rem;
	}
	.short {
		font-size: 0.75rem;
		color: var(--muted);
	}
	/* Cozy Modern gives every game its own pastel instead of alternating with red. */
	:global(:root[data-style='cozy']) .card {
		background: var(--tint);
		color: var(--text);
		border-color: transparent;
	}
	:global(:root[data-style='cozy']) .badge {
		background: var(--surface);
		border: 0;
		color: var(--deep);
	}
	:global(:root[data-style='cozy']) .card strong {
		font-size: 1.4rem;
		font-weight: 800;
	}
	:global(:root[data-style='cozy']) .blurb {
		color: color-mix(in srgb, var(--text) 82%, var(--tint));
	}
	:global(:root[data-style='cozy']) .status {
		border: 0;
		padding-top: 0;
		font-size: 0.85rem;
		font-weight: 800;
		color: color-mix(in srgb, var(--deep) 60%, var(--text));
	}
</style>

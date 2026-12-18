<script lang="ts">
	import { onMount } from 'svelte';
	import { localDate } from '@puzzlebox/engine';
	import GameArt from '#lib/components/GameArt.svelte';
	import GameIcon from '#lib/components/GameIcon.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { GAMES } from '#lib/games.ts';
	import { PROGRESS_EVENT } from '#lib/account.ts';
	import { getPlayer, isDefaultName } from '#lib/player.ts';
	import { gameToday, type Today } from '#lib/today.ts';

	// Each game keeps its own colours wherever its card moves to.
	const ready = GAMES.filter((g) => g.ready).map((g, i) => ({ ...g, tint: i % 6 }));
	const soon = GAMES.filter((g) => !g.ready);

	// All set in the browser: the page is prerendered at build time, when "today" means something else.
	let today = $state<Record<string, Today>>({});
	let loaded = $state(false);
	let dateLabel = $state(' ');
	let greeting = $state('Hello');
	let name = $state('');

	const streak = $derived(Math.max(0, ...Object.values(today).map((t) => t.streak)));
	const played = $derived(Object.values(today).filter((t) => t.played).length);
	const done = $derived(ready.filter((g) => today[g.id]?.done));
	const open = $derived(ready.filter((g) => !today[g.id]?.done));
	/** The first game not started yet, or else the first one left to finish. */
	const next = $derived(open.find((g) => !today[g.id]?.played) ?? open[0]);
	const rest = $derived(open.filter((g) => g !== next));

	function refresh() {
		const now = new Date();
		dateLabel = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
		const h = now.getHours();
		greeting = h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
		const player = getPlayer().name;
		// Skip the auto-generated "Player AB12" names; they read oddly in a greeting.
		name = isDefaultName(player) ? '' : player;
		const date = localDate();
		today = Object.fromEntries(ready.map((g) => [g.id, gameToday(g.id, date)]));
		loaded = true;
	}

	onMount(() => {
		refresh();
		// An installed app left open overnight comes back without loading the page again.
		const onShow = () => document.hidden || refresh();
		document.addEventListener('visibilitychange', onShow);
		window.addEventListener(PROGRESS_EVENT, refresh);
		return () => {
			document.removeEventListener('visibilitychange', onShow);
			window.removeEventListener(PROGRESS_EVENT, refresh);
		};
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

<!-- Hidden until the browser knows what's been played, so cards don't jump from one group to the other. -->
<div class="today" class:loaded>
	<section>
		<h2>Today’s puzzles</h2>
		{#if next}
			<a class="hero lift" class:long={/\S{9}/.test(next.name)} style="--tint: var(--t{next.tint}); --deep: var(--d{next.tint})" href="/play/{next.id}">
				<span class="art"><GameArt id={next.id} /></span>
				<span class="mono label">{today[next.id]?.label || 'Up next'}</span>
				<strong class="serif">{next.name}</strong>
				<span class="short">{next.short}</span>
				<span class="mono play">Play <Icon name="arrow-right" size={16} /></span>
			</a>
		{:else}
			<div class="finished box">
				<span class="check"><Icon name="check" size={20} /></span>
				<strong class="serif">All done for today</strong>
				<span>New puzzles arrive at midnight. Want more now?</span>
				<a class="btn primary" href="/archive">Play past puzzles</a>
			</div>
		{/if}
		{#if rest.length}
			<ul class="posters">
				{#each rest as g (g.id)}
					<li>
						<a class="poster lift" style="--tint: var(--t{g.tint}); --deep: var(--d{g.tint})" href="/play/{g.id}">
							<span class="art"><GameArt id={g.id} /></span>
							<strong class="serif">{g.name}</strong>
							{#if today[g.id]?.label}<span class="mono label">{today[g.id].label}</span>{/if}
							<span class="go"><Icon name="arrow-right" size={17} /></span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	{#if done.length}
		<section>
			<h2>Done today</h2>
			<ul class="done">
				{#each done as g (g.id)}
					<li>
						<a href="/play/{g.id}">
							<span class="check" class:missed={today[g.id].missed}><Icon name={today[g.id].missed ? 'cross' : 'check'} size={14} /></span>
							<strong class="serif">{g.name}</strong>
							<span class="mono">{today[g.id].label}</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>

{#if soon.length}
	<section>
		<h2>Coming soon</h2>
		<ul class="soon">
			{#each soon as g (g.id)}
				<li class="box">
					<span class="top"><GameIcon id={g.id} /><span class="mono tag">Soon</span></span>
					<strong>{g.name}</strong>
					<span class="hint">{g.short}</span>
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
		font-size: min(1rem, 4.4vw);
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
	.today {
		margin-top: 1.75rem;
		visibility: hidden;
	}
	.today.loaded {
		visibility: visible;
	}

	/* The board runs off the corner of its card. */
	.hero,
	.poster {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		overflow: hidden;
		border: 1.5px solid var(--outline);
		color: var(--text);
		text-decoration: none;
	}
	.art {
		position: absolute;
		aspect-ratio: 1;
	}
	.hero > :not(.art),
	.poster > :not(.art) {
		position: relative;
	}
	.label {
		font-size: 0.75rem;
		font-weight: 600;
		text-transform: var(--caps);
	}
	.hero {
		--art-on: #fbf9f3;
		--art-thread: #a3182d;
		--art-word: #121212;
		--art-edge: var(--text);
		min-height: 15.75rem;
		padding: 1.1rem;
		border-radius: var(--r-l);
		background: var(--feature);
		color: #fff;
	}
	.hero .art {
		right: -2.75rem;
		top: 1.6rem;
		width: min(13.1rem, 54vw);
	}
	.hero strong {
		margin-top: 0.5rem;
		max-width: 11rem;
		font-size: min(2.6rem, 10.6vw);
		line-height: 1;
	}
	.hero.long strong {
		font-size: min(2.1rem, 8.4vw);
	}
	.hero .short {
		margin: 0.6rem 0 1rem;
		width: 8rem;
		font-size: 0.875rem;
		line-height: 1.35;
	}
	.play {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		margin-top: auto;
		min-height: 2.75rem;
		padding: 0 1rem;
		border-radius: var(--r-pill);
		background: #fbf9f3;
		color: #121212;
		font-size: 0.8rem;
		font-weight: 600;
		text-transform: var(--caps);
	}

	.posters {
		gap: 0.9rem;
		margin-top: 0.9rem;
	}
	/* An odd one out at the end spans the row. */
	.posters li:last-child:nth-child(odd) {
		grid-column: span 2;
	}
	.poster {
		min-height: 11.5rem;
		padding: 0.8rem 0.75rem 0.75rem 0.85rem;
		border-radius: var(--r-l);
		background: var(--surface);
	}
	.poster .art {
		right: -1.5rem;
		bottom: -1.6rem;
		width: min(8.6rem, 35vw);
	}
	.poster strong {
		font-size: min(1.55rem, 6.3vw);
		line-height: 1.02;
	}
	.poster .label {
		margin-top: 0.3rem;
		font-size: 0.7rem;
		color: var(--muted);
	}
	.go {
		display: grid;
		place-items: center;
		width: 2.1rem;
		height: 2.1rem;
		margin-top: auto;
		border-radius: var(--r-round);
		background: var(--accent);
		color: #fff;
	}

	/* Wider cards have room for bigger boards. */
	@media (min-width: 520px) {
		.hero .art {
			right: -3rem;
			width: 16.5rem;
		}
		.poster .art {
			width: 10rem;
		}
	}

	.check {
		display: grid;
		place-items: center;
		width: 1.25rem;
		height: 1.25rem;
		border-radius: var(--r-round);
		background: var(--solid);
		color: var(--solid-text);
	}
	.check.missed {
		background: none;
		border: 1.5px solid var(--line);
		color: var(--muted);
	}
	.check :global(svg) {
		stroke-width: 3.2;
	}
	.done {
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.6rem;
	}
	.done li {
		display: grid;
	}
	.done a {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		min-height: 5.75rem;
		padding: 0.65rem;
		border: 1.5px solid var(--outline);
		border-radius: var(--r-m);
		background: color-mix(in srgb, var(--border) 60%, var(--bg));
		color: var(--text);
		text-decoration: none;
	}
	.done strong {
		margin-top: auto;
		padding-top: 0.4rem;
		font-size: min(1.08rem, 4.5vw);
		line-height: 1.1;
	}
	.done .mono {
		font-size: 0.7rem;
		font-weight: 600;
		text-transform: var(--caps);
		color: color-mix(in srgb, var(--muted) 70%, var(--text));
	}
	.finished {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.6rem;
		padding: 1.1rem;
		border-radius: var(--r-l);
		box-shadow: var(--sh-4);
		font-size: 0.9rem;
		line-height: 1.4;
	}
	.finished .check {
		width: 2rem;
		height: 2rem;
	}
	.finished strong {
		font-size: 1.9rem;
		line-height: 1.05;
	}
	.finished .btn {
		display: inline-flex;
		align-items: center;
		margin-top: 0.4rem;
		text-decoration: none;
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
	.hint {
		font-size: 0.75rem;
		color: var(--muted);
	}

	/* Cozy Modern gives every game its own pastel, and tips the boards a little. */
	:global(:root[data-style='cozy']) .hero,
	:global(:root[data-style='cozy']) .poster {
		background: var(--tint);
		color: var(--text);
	}
	:global(:root[data-style='cozy']) .hero {
		border-radius: 26px;
	}
	:global(:root[data-style='cozy']) .art {
		transform: rotate(-6deg);
	}
	:global(:root[data-style='cozy']) strong.serif {
		font-weight: 800;
	}
	:global(:root[data-style='cozy']) .hero strong {
		max-width: 9.75rem;
		font-size: min(2.1rem, 8.6vw);
	}
	:global(:root[data-style='cozy']) .hero.long strong {
		font-size: min(1.75rem, 7.2vw);
	}
	:global(:root[data-style='cozy']) .poster strong {
		font-size: min(1.25rem, 5.2vw);
	}
	:global(:root[data-style='cozy']) .poster .label {
		font-size: 0.8rem;
		color: color-mix(in srgb, var(--deep) 60%, var(--text));
	}
	:global(:root[data-style='cozy']) .play,
	:global(:root[data-style='cozy']) .go {
		background: var(--deep);
		color: var(--on-deep);
	}
	:global(:root[data-style='cozy']) .play {
		font-size: 0.95rem;
		font-weight: 800;
	}
	:global(:root[data-style='cozy']) .done a {
		border-color: var(--border);
		background: none;
	}
	:global(:root[data-style='cozy']) .done strong {
		font-size: min(0.95rem, 3.9vw);
	}
	:global(:root[data-style='cozy']) .done .mono {
		font-size: 0.8rem;
	}
	:global(:root[data-style='cozy']) .finished strong {
		font-size: 1.5rem;
	}
</style>

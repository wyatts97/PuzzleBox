<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { addDays, dayNumber, EPOCH, isIsoDate, localDate, type Days } from '@puzzlebox/engine';
	import { replaceState } from '$app/navigation';
	import { PROGRESS_EVENT } from '#lib/account.ts';
	import GameIcon from '#lib/components/GameIcon.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { longDate } from '#lib/day.ts';
	import { GAMES, LEVELLED } from '#lib/games.ts';
	import { getDays } from '#lib/stats.ts';

	const games = GAMES.filter((g) => g.ready);

	// Set in the browser: the page is prerendered at build time, when "today" means something else.
	let today = $state('');
	let picked = $state('');
	/** The month on show, as its first day. */
	let month = $state('');
	/** 0 Sunday to 6 Saturday, as the device's region writes calendars. */
	let firstDay = $state(0);
	/** Every result on this device, by game id. Read once: the calendar looks at hundreds of days. */
	let results = $state.raw<Record<string, Days>>({});
	const readResults = () => (results = Object.fromEntries(games.flatMap((g) => idsOf(g.id)).map((id) => [id, getDays(id)])));

	onMount(() => {
		today = localDate();
		readResults();
		const asked = new URL(location.href).searchParams.get('date') ?? '';
		picked = isIsoDate(asked) && asked >= EPOCH && asked <= today ? asked : addDays(today, -1) >= EPOCH ? addDays(today, -1) : today;
		month = monthOf(picked);
		try {
			const locale = new Intl.Locale(navigator.language) as Intl.Locale & { getWeekInfo?(): { firstDay: number }; weekInfo?: { firstDay: number } };
			firstDay = ((locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay ?? 7) % 7;
		} catch {
			// Sunday it is.
		}
		// Results may arrive from another device.
		window.addEventListener(PROGRESS_EVENT, readResults);
		return () => window.removeEventListener(PROGRESS_EVENT, readResults);
	});

	const monthOf = (iso: string) => `${iso.slice(0, 7)}-01`;
	const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
	const nextMonth = $derived(month && monthOf(addDays(month, 31)));
	const lastMonth = $derived(month && monthOf(addDays(month, -1)));
	const blanks = $derived(month ? (weekday(month) - firstDay + 7) % 7 : 0);
	const days = $derived.by(() => {
		const out: string[] = [];
		for (let d = month; d && d < nextMonth; d = addDays(d, 1)) out.push(d);
		return out;
	});
	/** 2026-01-04 was a Sunday. */
	const weekdays = $derived(Array.from({ length: 7 }, (_, i) => longDate(addDays('2026-01-04', firstDay + i), { weekday: 'short' })));

	const idsOf = (game: string) => LEVELLED[game] ?? [game];
	/** How many of a day's games were played, counting a game with levels once. */
	const playedOn = (date: string) => games.filter((g) => idsOf(g.id).some((id) => results[id]?.[date])).length;
	const href = (game: string, date: string, level = '') => `/play/${game}?${new URLSearchParams({ ...(date < today && { date }), ...(level && { level }) })}`;

	async function pick(date: string) {
		picked = date;
		// So coming back from a game returns to this day.
		replaceState(`/archive?date=${date}`, {});
		await tick();
		document.getElementById('day')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
	}
</script>

<svelte:head><title>Archive · Puzzlebox</title></svelte:head>

<h1>Archive</h1>
<p class="intro">Play any day since {longDate(EPOCH, { month: 'long', day: 'numeric', year: 'numeric' })}. Past puzzles don’t change your streak, stats or the leaderboards.</p>

{#if month}
	<section class="calendar box" aria-label="Calendar">
		<header>
			<button aria-label="Previous month" disabled={lastMonth < monthOf(EPOCH)} onclick={() => (month = lastMonth)}><Icon name="chevron-left" /></button>
			<h2 aria-live="polite">{longDate(month, { month: 'long', year: 'numeric' })}</h2>
			<button aria-label="Next month" disabled={nextMonth > today} onclick={() => (month = nextMonth)}><Icon name="chevron-right" /></button>
		</header>
		<div class="grid">
			{#each weekdays as w (w)}<span class="weekday" aria-hidden="true">{w}</span>{/each}
			{#each days as d, i (d)}
				{@const open = d >= EPOCH && d <= today}
				{@const played = open ? playedOn(d) : 0}
				<button
					class="day"
					class:on={d === picked}
					class:today={d === today}
					style={i === 0 ? `grid-column: ${blanks + 1}` : ''}
					disabled={!open}
					aria-pressed={d === picked}
					aria-label="{longDate(d)}{open ? `, ${played} of ${games.length} played` : ''}"
					onclick={() => pick(d)}
				>
					{Number(d.slice(8))}
					<span class="meter" class:some={played > 0}><span style="width: {(played / games.length) * 100}%"></span></span>
				</button>
			{/each}
		</div>
	</section>

	<section id="day">
		<h2>{longDate(picked)} <span class="mono">#{dayNumber(picked)}</span></h2>
		<ul>
			{#each games as g (g.id)}
				{@const levels = LEVELLED[g.id]}
				<li>
					<GameIcon id={g.id} size={26} />
					<strong>{g.name}</strong>
					<span class="go">
						{#each levels ?? [g.id] as id (id)}
							{@const r = results[id]?.[picked]}
							{@const level = levels ? id.slice(g.id.length + 1) : ''}
							<a class="box" class:played={r} href={href(g.id, picked, level)} aria-label="{g.name}{level && `, ${level}`}{r ? (r.solved ? ', solved' : ', missed') : ''}">
								{#if r?.solved}<Icon name="check" size="0.9em" />{/if}{level ? level[0].toUpperCase() + level.slice(1) : (r ? (r.solved ? 'Solved' : 'Missed') : 'Play')}
							</a>
						{/each}
					</span>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	h1 {
		margin: 0.5rem 0 0.4rem;
		font-size: 2rem;
	}
	h2 {
		margin: 0;
		font-size: 1.1rem;
	}
	h2 .mono {
		font-size: 0.8rem;
		font-weight: 500;
		color: var(--muted);
	}
	.intro {
		margin: 0 0 1.1rem;
		font-size: 0.9rem;
		line-height: 1.5;
		color: var(--muted);
	}
	.calendar {
		padding: 0.6rem;
		box-shadow: var(--sh-4);
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 0.4rem;
	}
	header button {
		width: 2.75rem;
		height: 2.75rem;
		display: grid;
		place-items: center;
		padding: 0;
		border: 0;
		border-radius: var(--r-round);
		background: none;
		color: var(--text);
	}
	header button:disabled {
		opacity: 0.25;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 0.25rem;
	}
	.weekday {
		text-align: center;
		font-size: 0.7rem;
		color: var(--muted);
	}
	.day {
		min-height: 2.75rem;
		display: grid;
		align-content: center;
		justify-items: center;
		gap: 0.3rem;
		padding: 0;
		border: 1.5px solid transparent;
		border-radius: var(--r-s);
		background: none;
		color: var(--text);
		font-family: var(--font-mono);
		font-size: 0.9rem;
		font-weight: 600;
	}
	.day:disabled {
		font-weight: 400;
		color: var(--muted);
		opacity: 0.45;
		cursor: default;
	}
	.day.today {
		border-color: var(--rule);
	}
	.day.on {
		background: var(--solid);
		color: var(--solid-text);
	}
	.meter {
		width: 1.4rem;
		height: 3px;
		overflow: hidden;
		border-radius: var(--r-pill);
	}
	.meter.some {
		background: color-mix(in srgb, currentColor 25%, transparent);
	}
	.meter span {
		display: block;
		height: 100%;
		background: var(--accent-text);
	}
	.day.on .meter span {
		background: currentColor;
	}
	#day {
		margin-top: 1.5rem;
		scroll-margin: 1rem;
	}
	ul {
		list-style: none;
		margin: 0.5rem 0 0;
		padding: 0;
	}
	li {
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: center;
		gap: 0.7rem;
		padding: 0.55rem 0;
		border-bottom: 1px solid var(--border);
		--icon-accent: var(--accent);
	}
	.go {
		display: flex;
		gap: 0.35rem;
	}
	.go a {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
		min-width: 3.1rem;
		min-height: 2.4rem;
		padding: 0 0.55rem;
		border-radius: var(--r-pill);
		box-shadow: var(--sh-0);
		color: var(--text);
		font-family: var(--font-mono);
		font-size: 0.72rem;
		font-weight: 600;
		text-decoration: none;
		text-transform: var(--caps);
	}
	.go a.played {
		background: var(--miss);
		color: var(--miss-text);
	}
</style>

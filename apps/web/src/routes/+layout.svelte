<script lang="ts">
	// Fonts ship with the app (OFL-licensed, via @fontsource) so it works offline and makes no third-party requests.
	import '@fontsource/ibm-plex-sans/latin-400.css';
	import '@fontsource/ibm-plex-sans/latin-500.css';
	import '@fontsource/ibm-plex-sans/latin-600.css';
	import '@fontsource/ibm-plex-mono/latin-500.css';
	import '@fontsource/ibm-plex-mono/latin-600.css';
	import '@fontsource/space-grotesk/latin-500.css';
	import '@fontsource/space-grotesk/latin-700.css';
	import '@fontsource/nunito/latin-400.css';
	import '@fontsource/nunito/latin-600.css';
	import '@fontsource/nunito/latin-700.css';
	import '@fontsource/nunito/latin-800.css';
	import '@fontsource/dm-serif-display/latin-400.css';
	import '@fontsource/dm-serif-display/latin-400-italic.css';
	import '../app.css';
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { watchProgress } from '#lib/account.ts';
	import HowToPlay from '#lib/components/HowToPlay.svelte';
	import { longDate, playDay } from '#lib/day.ts';
	import { migrateLocal } from '#lib/migrate.ts';
	import { saveAhead } from '#lib/offline.ts';
	import { flush } from '#lib/sync.ts';
	import { effectiveTheme, setThemePref, syncThemeColor } from '#lib/theme.ts';

	// Before any page reads saved data (this runs ahead of the pages inside the layout).
	// On the server there's no localStorage, so it does nothing.
	migrateLocal();

	let { children } = $props();
	let dark = $state(false);
	let showHelp = $state(false);
	/** A new version is installed; reloading switches to it (progress is saved as you play). */
	let updateReady = $state(false);

	/** Games that have a How to play sheet. */
	const HELP_GAMES = ['fiver', 'wordwheel', 'foursides', 'pocket', 'sudoku', 'spots', 'clusters', 'weave'];
	const game = $derived(page.url.pathname.match(/^\/play\/([^/]+)/)?.[1] ?? '');
	const hasHelp = $derived(HELP_GAMES.includes(game));
	/** Pages that use the space beside the usual column on a big screen. */
	const wide = $derived(game === 'pocket' || page.url.pathname.startsWith('/admin'));

	/** The past day being played, if any. Set in the browser: pages are prerendered without a query string. */
	let archiveDate = $state('');
	afterNavigate(() => {
		const day = playDay();
		archiveDate = game && day.archived ? day.date : '';
	});

	// Leaving the game closes its help.
	$effect(() => {
		if (!hasHelp) showHelp = false;
	});

	onMount(() => {
		dark = effectiveTheme() === 'dark';
		syncThemeColor();
		const media = matchMedia('(prefers-color-scheme: dark)');
		const onSystem = () => (dark = effectiveTheme() === 'dark');
		media.addEventListener('change', onSystem);
		// The settings page can change the theme too.
		const observer = new MutationObserver(onSystem);
		observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

		void flush();
		window.addEventListener('online', flush);
		// Leaving the app sends anything still waiting to go as a batch.
		document.addEventListener('visibilitychange', flush);
		void saveAhead();
		window.addEventListener('online', saveAhead);
		document.addEventListener('visibilitychange', saveAhead);
		const stopWatching = watchProgress();

		// Updates. An installed app reopened from the background doesn't load a page, so the
		// browser never checks for a new service worker on its own: check whenever it comes back.
		const sw = 'serviceWorker' in navigator ? navigator.serviceWorker : null;
		const hadWorker = !!sw?.controller;
		const checkForUpdate = () => {
			if (!document.hidden) sw?.getRegistration().then((r) => r?.update()).catch(() => {});
		};
		// The new worker takes over at once; the page still runs the old code until it reloads.
		const onNewWorker = () => {
			if (!hadWorker) return; // first install, nothing old to replace
			if (page.url.pathname === '/') location.reload();
			else updateReady = true;
		};
		document.addEventListener('visibilitychange', checkForUpdate);
		sw?.addEventListener('controllerchange', onNewWorker);
		return () => {
			document.removeEventListener('visibilitychange', checkForUpdate);
			sw?.removeEventListener('controllerchange', onNewWorker);
			media.removeEventListener('change', onSystem);
			observer.disconnect();
			window.removeEventListener('online', flush);
			document.removeEventListener('visibilitychange', flush);
			window.removeEventListener('online', saveAhead);
			document.removeEventListener('visibilitychange', saveAhead);
			stopWatching();
		};
	});

	function toggleTheme() {
		setThemePref(dark ? 'light' : 'dark');
		dark = !dark;
	}
</script>

<header class:wide>
	{#if page.url.pathname === '/'}
		<a class="brand" href="/">
			<svg aria-hidden="true" width="24" height="24" viewBox="0 0 26 26">
				<rect width="12" height="12" class="ink" />
				<rect x="14" width="12" height="12" class="red" />
				<rect x="0.75" y="14.75" width="10.5" height="10.5" class="outline" />
				<rect x="14" y="14" width="12" height="12" class="ink" />
			</svg>
			Puzzlebox
		</a>
	{:else}
		<a class="icon-btn plain" href={archiveDate ? `/archive?date=${archiveDate}` : '/'} aria-label={archiveDate ? 'Archive' : 'All games'}>
			<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg>
		</a>
	{/if}
	{#if archiveDate}<span class="day mono">{longDate(archiveDate, { month: 'short', day: 'numeric', year: 'numeric' })}</span>{/if}
	<div class="tools">
		{#if hasHelp}
			<button class="icon-btn box" onclick={() => (showHelp = true)} aria-label="How to play" aria-haspopup="dialog">
				<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
					<path d="M8.5 9a3.5 3.5 0 1 1 5.2 3.1c-1 .55-1.7 1.3-1.7 2.4V15" />
					<rect x="11" y="18" width="2" height="2" class="dot" />
				</svg>
			</button>
		{/if}
		<button class="icon-btn box" onclick={toggleTheme} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}>
			{#if dark}
				<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
					<circle cx="12" cy="12" r="4" />
					<path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
				</svg>
			{:else}
				<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /></svg>
			{/if}
		</button>
		<a class="icon-btn box" href="/settings" aria-label="Settings">
			<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
				<path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
				<rect x="14" y="4.5" width="4" height="5" />
				<rect x="6" y="14.5" width="4" height="5" />
			</svg>
		</a>
	</div>
</header>

<main class:wide>
	{@render children()}
</main>

{#if showHelp}<HowToPlay {game} onclose={() => (showHelp = false)} />{/if}

{#if updateReady}
	<div class="update box" role="status">
		<span>A new version of Puzzlebox is ready.</span>
		<button class="btn primary" onclick={() => location.reload()}>Reload</button>
	</div>
{/if}

<style>
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		height: 4rem;
		padding: 0 1.1rem;
		max-width: 560px;
		margin: 0 auto;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		font-family: var(--font-display);
		font-weight: 700;
		font-size: 1.25rem;
		letter-spacing: -0.01em;
		color: var(--text);
		text-decoration: none;
	}
	.ink {
		fill: var(--text);
	}
	.red {
		fill: var(--accent);
	}
	.outline {
		fill: none;
		stroke: var(--text);
		stroke-width: 1.5;
	}
	.day {
		margin-right: auto;
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--muted);
	}
	.tools {
		display: flex;
		gap: 0.5rem;
	}
	.icon-btn {
		width: 2.6rem;
		height: 2.6rem;
		display: grid;
		place-items: center;
		color: var(--text);
		padding: 0;
	}
	.icon-btn.box {
		border-radius: var(--r-round);
	}
	.brand rect {
		rx: var(--icon-rx);
	}
	.icon-btn.plain {
		margin-left: -0.6rem;
	}
	.icon-btn svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: var(--cap);
	}
	.icon-btn .dot {
		fill: currentColor;
		stroke: none;
	}
	main {
		max-width: 560px;
		margin: 0 auto;
		padding: 0.5rem 1.1rem 2rem;
	}
	@media (min-width: 900px) {
		header.wide,
		main.wide {
			max-width: 56rem;
		}
	}
	.update {
		position: fixed;
		left: 50%;
		bottom: calc(1rem + env(safe-area-inset-bottom));
		transform: translateX(-50%);
		z-index: 60;
		width: min(calc(100% - 2rem), 26rem);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.6rem 0.6rem 0.6rem 0.9rem;
		background: var(--bg);
		box-shadow: var(--sh-4);
		font-size: 0.9rem;
	}
</style>

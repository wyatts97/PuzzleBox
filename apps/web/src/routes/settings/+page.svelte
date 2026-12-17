<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { getPlayer, setPlayerName } from '#lib/player.ts';
	import { clearAll } from '#lib/storage.ts';
	import { getThemePref, setThemePref, type ThemePref } from '#lib/theme.ts';

	const THEMES: { value: ThemePref; label: string }[] = [
		{ value: 'system', label: 'System' },
		{ value: 'light', label: 'Light' },
		{ value: 'dark', label: 'Dark' }
	];

	let theme = $state<ThemePref>('system');
	let name = $state('');
	let saved = $state(false);
	let sourceUrl = $state<string | null>(null);

	onMount(() => {
		name = getPlayer().name;
		theme = getThemePref();
		fetch('/api/about')
			.then((r) => r.json())
			.then((a: { sourceUrl: string | null }) => (sourceUrl = a.sourceUrl))
			.catch(() => {});
	});

	function save(e: SubmitEvent) {
		e.preventDefault();
		name = setPlayerName(name).name;
		saved = true;
		setTimeout(() => (saved = false), 1500);
	}

	function reset() {
		if (confirm('Delete all progress and stats stored on this device? Results already on the server stay there.')) {
			clearAll();
			name = getPlayer().name;
		}
	}
</script>

<svelte:head><title>Settings · Puzzlebox</title></svelte:head>

<h1>Settings</h1>

<form onsubmit={save}>
	<label for="name">Name on leaderboards</label>
	<div class="row">
		<input id="name" bind:value={name} maxlength="24" autocomplete="nickname" />
		<button class="btn primary" type="submit">{saved ? 'Saved' : 'Save'}</button>
	</div>
</form>

<section>
	<h2 id="theme-label">Theme</h2>
	<div class="segmented" role="radiogroup" aria-labelledby="theme-label">
		{#each THEMES as t (t.value)}
			<button
				role="radio"
				aria-checked={theme === t.value}
				class:on={theme === t.value}
				onclick={() => {
					theme = t.value;
					setThemePref(t.value);
				}}>{t.label}</button
			>
		{/each}
	</div>
</section>

<section>
	<h2>Install on your phone</h2>
	<p>
		<strong>iPhone/iPad:</strong> open this site in Safari, tap Share, then <em>Add to Home Screen</em>.<br />
		<strong>Android:</strong> open it in Chrome and tap <em>Install app</em> (or the <Icon name="more-vert" size="1.1em" label="menu" /> menu, then <em>Add to Home screen</em>).
	</p>
	<p class="muted">Installing needs HTTPS. Once installed, games work offline and sync when you reconnect.</p>
</section>

<section>
	<h2>Data</h2>
	<button class="btn" onclick={reset}>Reset this device</button>
</section>

<section>
	<h2>About</h2>
	<p class="muted">
		Puzzlebox is free, open-source and self-hosted. It is not affiliated with any newspaper or puzzle publisher.
		Word lists come from SCOWL.
	</p>
	<p class="muted">
		Licensed under the
		<a href="https://www.gnu.org/licenses/agpl-3.0.html" rel="noopener" target="_blank">GNU AGPL v3 or later</a>.
		{#if sourceUrl}
			<a href={sourceUrl} rel="noopener" target="_blank">Get the source code</a> of this version.
		{/if}
	</p>
</section>

<style>
	h1 {
		margin: 0.25rem 0 1rem;
	}
	h2 {
		font-size: 1.1rem;
		margin: 1.75rem 0 0.6rem;
	}
	.segmented {
		display: flex;
		border: 1.5px solid var(--line);
		box-shadow: 3px 3px 0 var(--shadow);
		width: fit-content;
	}
	.segmented button {
		border: 0;
		background: var(--surface);
		min-height: 2.75rem;
		padding: 0 1.1rem;
		font-family: var(--font-mono);
		font-size: 0.8rem;
		font-weight: 600;
		text-transform: uppercase;
	}
	.segmented button + button {
		border-left: 1.5px solid var(--line);
	}
	.segmented button.on {
		background: var(--text);
		color: var(--bg);
	}
	label {
		font-weight: 600;
		display: block;
		margin-bottom: 0.4rem;
	}
	.row {
		display: flex;
		gap: 0.5rem;
	}
	input {
		flex: 1;
		font: inherit;
		padding: 0.6rem 0.8rem;
		border: 1.5px solid var(--line);
		border-radius: 0;
		background: var(--surface);
		color: var(--text);
	}
	.muted {
		color: var(--muted);
	}
</style>

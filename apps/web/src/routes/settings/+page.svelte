<script lang="ts">
	import { onMount } from 'svelte';
	import { getAccount, PROGRESS_EVENT, syncProgress } from '#lib/account.ts';
	import Account from '#lib/components/Account.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { getIcon, setIcon, type IconPref } from '#lib/icon.ts';
	import { getPlayer, setPlayerName } from '#lib/player.ts';
	import { clearAll } from '#lib/storage.ts';
	import { getContrast, getStyle, getThemePref, setContrast, setStyle, setThemePref, type ContrastPref, type StylePref, type ThemePref } from '#lib/theme.ts';

	const STYLES: { value: StylePref; label: string; about: string }[] = [
		{ value: 'ink', label: 'Ink Classic', about: 'Square edges, black ink and one red.' },
		{ value: 'cozy', label: 'Cozy Modern', about: 'Rounded tiles, soft shadows and warm pastels.' }
	];
	const MODES: { value: ThemePref; label: string }[] = [
		{ value: 'system', label: 'System' },
		{ value: 'light', label: 'Light' },
		{ value: 'dark', label: 'Dark' }
	];
	const CONTRASTS: { value: ContrastPref; label: string }[] = [
		{ value: 'standard', label: 'Standard' },
		{ value: 'high', label: 'High' }
	];
	const ICONS: { value: IconPref; label: string; src: string }[] = [
		{ value: 'light', label: 'Light', src: '/icons/apple-touch-icon.png' },
		{ value: 'dark', label: 'Dark', src: '/icons/apple-touch-icon-dark.png' }
	];

	let style = $state<StylePref>('ink');
	let theme = $state<ThemePref>('system');
	let contrast = $state<ContrastPref>('standard');
	let icon = $state<IconPref>('light');
	let accounts = $state(false);
	let name = $state('');
	let saved = $state(false);
	let sourceUrl = $state<string | null>(null);

	onMount(() => {
		name = getPlayer().name;
		style = getStyle();
		theme = getThemePref();
		contrast = getContrast();
		icon = getIcon();
		fetch('/api/about')
			.then((r) => r.json())
			.then((a: { sourceUrl: string | null; accounts: boolean }) => {
				sourceUrl = a.sourceUrl;
				accounts = a.accounts;
			})
			.catch(() => {});
		// The name may have been changed on another device. Leave it alone while it's being edited here.
		const onProgress = () => {
			if (document.activeElement?.id !== 'name') readName();
		};
		window.addEventListener(PROGRESS_EVENT, onProgress);
		return () => window.removeEventListener(PROGRESS_EVENT, onProgress);
	});

	const readName = () => (name = getPlayer().name);

	function save(e: SubmitEvent) {
		e.preventDefault();
		name = setPlayerName(name).name;
		void syncProgress();
		saved = true;
		setTimeout(() => (saved = false), 1500);
	}

	function pickStyle(v: StylePref) {
		style = v;
		setStyle(v);
	}

	function pickMode(v: ThemePref) {
		theme = v;
		setThemePref(v);
	}

	function pickContrast(v: ContrastPref) {
		contrast = v;
		setContrast(v);
	}

	function pickIcon(v: IconPref) {
		icon = v;
		setIcon(v);
	}

	/** Arrow keys move through a radio group, like native radio buttons. */
	function arrows(e: KeyboardEvent) {
		const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
		if (!step) return;
		e.preventDefault();
		const radios = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role=radio]')];
		const next = radios[(radios.indexOf(document.activeElement as HTMLElement) + step + radios.length) % radios.length];
		next.focus();
		next.click();
	}

	function reset() {
		const kept = getAccount() ? 'You’ll be signed out, and your account keeps what it has saved.' : 'Results already on the server stay there.';
		if (confirm(`Delete all progress and stats stored on this device? ${kept}`)) {
			clearAll();
			location.reload();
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

{#if accounts}<Account onchange={readName} />{/if}

<section>
	<h2 id="theme-label">Theme</h2>
	<div class="themes" role="radiogroup" tabindex="-1" aria-labelledby="theme-label" onkeydown={arrows}>
		{#each STYLES as t (t.value)}
			<button
				class="theme box"
				role="radio"
				aria-checked={style === t.value}
				tabindex={style === t.value ? 0 : -1}
				class:on={style === t.value}
				onclick={() => pickStyle(t.value)}
			>
				<!-- data-style gives the preview that theme's own colours and shapes. -->
				<span class="preview" data-style={t.value} aria-hidden="true">
					<span class="tile solid">P</span><span class="tile near">U</span><span class="tile">Z</span>
				</span>
				<span class="name">{t.label}{#if style === t.value}<Icon name="check" size="1.1em" />{/if}</span>
				<span class="about">{t.about}</span>
			</button>
		{/each}
	</div>
</section>

<section>
	<h2 id="mode-label">Light or dark</h2>
	<div class="segmented" role="radiogroup" tabindex="-1" aria-labelledby="mode-label" onkeydown={arrows}>
		{#each MODES as m (m.value)}
			<button
				role="radio"
				aria-checked={theme === m.value}
				tabindex={theme === m.value ? 0 : -1}
				class:on={theme === m.value}
				onclick={() => pickMode(m.value)}>{m.label}</button
			>
		{/each}
	</div>
</section>

<section>
	<h2 id="contrast-label">Contrast</h2>
	<div class="segmented" role="radiogroup" tabindex="-1" aria-labelledby="contrast-label" onkeydown={arrows}>
		{#each CONTRASTS as c (c.value)}
			<button
				role="radio"
				aria-checked={contrast === c.value}
				tabindex={contrast === c.value ? 0 : -1}
				class:on={contrast === c.value}
				onclick={() => pickContrast(c.value)}>{c.label}</button
			>
		{/each}
	</div>
	<p class="muted">High makes small text and edges stronger, and marks Fiver guesses in blue and orange, which are easier to tell apart if you’re colour-blind.</p>
</section>

<section>
	<h2 id="icon-label">App icon</h2>
	<div class="icons" role="radiogroup" tabindex="-1" aria-labelledby="icon-label" onkeydown={arrows}>
		{#each ICONS as i (i.value)}
			<button
				class="theme box"
				role="radio"
				aria-checked={icon === i.value}
				tabindex={icon === i.value ? 0 : -1}
				class:on={icon === i.value}
				onclick={() => pickIcon(i.value)}
			>
				<img src={i.src} alt="" width="64" height="64" />
				<span class="name">{i.label}{#if icon === i.value}<Icon name="check" size="1.1em" />{/if}</span>
			</button>
		{/each}
	</div>
	<p class="muted">
		Pick one before you add Puzzlebox to your home screen. If it’s already there on an iPhone or iPad, the icon stays as it is until you
		remove the app and add it again{accounts ? ', so make sure you’re signed in to keep your progress' : ', which also deletes the progress saved in it'}.
		Android may take a while to switch over.
	</p>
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
		padding: var(--seg-pad);
		background: var(--seg-bg);
		border-radius: var(--r-pill);
		display: flex;
		border: 1.5px solid var(--outline);
		box-shadow: var(--sh-seg);
		width: fit-content;
	}
	.segmented button {
		border: 0;
		border-radius: var(--r-pill);
		background: var(--seg-btn);
		min-height: 2.75rem;
		padding: 0 1.1rem;
		font-family: var(--font-mono);
		font-size: 0.8rem;
		font-weight: 600;
		text-transform: var(--caps);
	}
	.segmented button + button {
		border-left: 1.5px solid var(--outline);
	}
	.segmented button.on {
		background: var(--seg-on);
		color: var(--seg-on-text);
		box-shadow: var(--sh-0);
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
		border: 1.5px solid var(--rule);
		border-radius: var(--r-m);
		background: var(--surface);
		color: var(--text);
	}
	.muted {
		color: var(--muted);
	}
	.themes {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.9rem;
	}
	.icons {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.9rem;
	}
	.icons img {
		display: block;
		margin: 0.5rem auto 0.4rem;
		border: 1px solid var(--border);
		border-radius: 22.5%; /* about how phones crop it */
	}
	.theme {
		display: grid;
		align-content: start;
		gap: 0.35rem;
		padding: 0.6rem 0.6rem 0.8rem;
		text-align: left;
	}
	.theme.on {
		outline: 3px solid var(--accent-text);
		outline-offset: 2px;
	}
	.preview {
		display: flex;
		justify-content: center;
		gap: 0.4rem;
		padding: 1.1rem 0.25rem;
		margin-bottom: 0.3rem;
		background: var(--bg);
		border: 1px solid var(--border);
		border-radius: var(--r-m);
		color: var(--text);
	}
	.tile {
		width: 2.2rem;
		aspect-ratio: 1;
		display: grid;
		place-items: center;
		border: 1.5px solid var(--outline);
		border-radius: calc(var(--r-m) * 0.75);
		background: var(--surface);
		box-shadow: var(--sh-2);
		font-family: var(--font-display);
		font-size: 1.1rem;
		font-weight: 700;
	}
	.tile.solid {
		background: var(--solid);
		color: var(--solid-text);
	}
	.tile.near {
		background: var(--near);
		color: var(--near-text);
	}
	.name {
		display: flex;
		align-items: center;
		justify-content: space-between;
		font-family: var(--font-display);
		font-weight: 700;
	}
	.about {
		font-size: 0.8rem;
		line-height: 1.35;
		color: var(--muted);
	}
</style>

<script lang="ts">
	import { onMount } from 'svelte';
	import { getAccount, hasProgress, signIn, signOut, signUp } from '#lib/account.ts';
	import Segmented from './Segmented.svelte';

	/** Sign in, sign up or sign out. Shown in Settings when the server has accounts turned on. */
	let { onchange }: { onchange: () => void } = $props();

	const MODES = [
		['in', 'Sign in'],
		['up', 'Create account']
	] as const;

	let username = $state('');
	let password = $state('');
	let mode = $state<'in' | 'up'>('in');
	let keep = $state(true);
	let playedHere = $state(false);
	let secure = $state(true);
	let account = $state<string | null>(null);
	let busy = $state(false);
	let problem = $state('');

	onMount(() => {
		refresh();
		secure = isSecureContext;
	});

	function refresh() {
		account = getAccount()?.username ?? null;
		playedHere = hasProgress();
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		problem = '';
		try {
			if (mode === 'up') await signUp(username, password);
			// With nothing played here there's nothing to delete, so keep whatever there is (such as a half-finished board).
			else await signIn(username, password, keep || !playedHere);
			username = password = '';
		} catch (err) {
			problem = (err as Error).message;
		}
		busy = false;
		refresh();
		onchange();
	}

	async function leave() {
		busy = true;
		if ((await signOut()) || confirm('Your latest progress couldn’t be saved to your account. Sign out anyway and lose it?')) await signOut(true);
		busy = false;
		refresh();
		onchange();
	}
</script>

<section>
	<h2>Account</h2>
	{#if account}
		<p>Signed in as <strong>{account}</strong>. Your streaks, stats and finished puzzles are the same on every device you sign in on.</p>
		<button class="btn" onclick={leave} disabled={busy}>Sign out</button>
	{:else}
		<p class="muted">Optional. An account carries your streaks, stats and leaderboard places to your other devices.</p>
		<form onsubmit={submit}>
			<Segmented options={MODES} bind:value={mode} label="Sign in or create an account" />
			<div>
				<label for="username">Username</label>
				<input id="username" bind:value={username} required minlength="3" maxlength="20" autocomplete="username" autocapitalize="none" spellcheck="false" />
			</div>
			<div>
				<label for="password">Password</label>
				<input
					id="password"
					type="password"
					bind:value={password}
					required
					minlength={mode === 'up' ? 8 : undefined}
					maxlength="200"
					autocomplete={mode === 'up' ? 'new-password' : 'current-password'}
					aria-describedby={mode === 'up' ? 'password-hint' : undefined}
				/>
				{#if mode === 'up'}<p class="hint" id="password-hint">At least 8 characters. There’s no email reset, so keep it somewhere safe.</p>{/if}
			</div>
			{#if mode === 'in' && playedHere}
				<label class="keep">
					<input type="checkbox" bind:checked={keep} />
					<span>Add this device’s progress to my account</span>
				</label>
				{#if !keep}<p class="hint">Streaks and stats saved on this device will be deleted.</p>{/if}
			{/if}
			{#if !secure}<p class="hint">This page isn’t using HTTPS, so other people on the network could see your password. Don’t reuse one from somewhere else.</p>{/if}
			<p class="problem" role="alert">{problem}</p>
			<button class="btn primary" type="submit" disabled={busy}>{busy ? 'One moment…' : mode === 'up' ? 'Create account' : 'Sign in'}</button>
		</form>
	{/if}
</section>

<style>
	h2 {
		font-size: 1.1rem;
		margin: 1.75rem 0 0.6rem;
	}
	form {
		display: grid;
		gap: 0.9rem;
	}
	label {
		display: block;
		margin-bottom: 0.4rem;
		font-weight: 600;
	}
	input:not([type='checkbox']) {
		width: 100%;
		font: inherit;
		padding: 0.6rem 0.8rem;
		border: 1.5px solid var(--rule);
		border-radius: var(--r-m);
		background: var(--surface);
		color: var(--text);
	}
	.keep {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-height: 2.75rem;
		margin: 0;
		font-weight: 400;
	}
	.keep input {
		width: 1.25rem;
		height: 1.25rem;
		margin: 0;
		accent-color: var(--solid);
	}
	.muted,
	.hint {
		color: var(--muted);
	}
	.hint {
		margin: 0.4rem 0 0;
		font-size: 0.85rem;
		line-height: 1.4;
	}
	form > .hint {
		margin: 0;
	}
	.problem {
		margin: 0;
		font-weight: 600;
		color: var(--accent-text);
	}
	.problem:empty {
		display: none;
	}
	.btn {
		justify-self: start;
	}
	.btn:disabled {
		opacity: 0.6;
	}
</style>

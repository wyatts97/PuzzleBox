<script lang="ts">
	import { goto } from '$app/navigation';
	import { adminPost, messageOf } from '#lib/admin.ts';

	let password = $state('');
	let error = $state('');
	let busy = $state(false);

	async function signIn(e: SubmitEvent) {
		e.preventDefault();
		if (busy) return;
		busy = true;
		error = '';
		try {
			await adminPost('sign-in', { password });
			await goto('/admin');
		} catch (err) {
			error = messageOf(err);
			password = '';
		}
		busy = false;
	}
</script>

<form class="box" onsubmit={signIn}>
	<h1>Admin</h1>
	<!-- Gives password managers a name to save the password under. -->
	<input class="sr-only" name="username" autocomplete="username" value="admin" readonly tabindex="-1" aria-hidden="true" />
	<label for="password">Password</label>
	<input id="password" type="password" autocomplete="current-password" required bind:value={password} aria-describedby="sign-in-error" />
	<p id="sign-in-error" class="error" role="alert">{error}</p>
	<button class="btn primary" type="submit">{busy ? 'Signing in…' : 'Sign in'}</button>
	<p class="muted">It’s the <span class="mono">ADMIN_PASSWORD</span> in your server’s settings file.</p>
</form>

<style>
	form {
		max-width: 22rem;
		margin: 2rem auto 0;
		padding: 1.5rem;
		display: grid;
		gap: 0.5rem;
		box-shadow: var(--sh-4);
	}
	h1 {
		margin: 0 0 0.5rem;
	}
	label {
		font-weight: 600;
	}
	input {
		font: inherit;
		padding: 0.7rem 0.8rem;
		border: 1.5px solid var(--rule);
		border-radius: var(--r-m);
		background: var(--bg);
		color: var(--text);
	}
	p {
		margin: 0;
	}
	.error {
		min-height: 1.4em;
		color: var(--accent-text);
		font-size: 0.9rem;
	}
	.muted {
		margin-top: 0.5rem;
		color: var(--muted);
		font-size: 0.85rem;
	}
</style>

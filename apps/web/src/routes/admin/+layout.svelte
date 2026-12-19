<script lang="ts">
	import { page } from '$app/state';
	import { adminPost } from '#lib/admin.ts';

	let { children } = $props();
	const signingIn = $derived(page.route.id === '/admin/sign-in');
	const TABS = [
		{ href: '/admin', label: 'Dashboard' },
		{ href: '/admin/puzzles', label: 'Puzzles' }
	];
	const current = (href: string) => (href === '/admin' ? page.url.pathname === href : page.url.pathname.startsWith(href));

	async function signOut() {
		await adminPost('sign-out').catch(() => {});
		location.assign('/admin/sign-in');
	}
</script>

<svelte:head><title>Admin · Puzzlebox</title></svelte:head>

{#if !signingIn}
	<nav aria-label="Admin">
		{#each TABS as t (t.href)}<a href={t.href} aria-current={current(t.href) ? 'page' : undefined}>{t.label}</a>{/each}
		<button onclick={signOut}>Sign out</button>
	</nav>
{/if}

{@render children()}

<style>
	nav {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		margin-bottom: 1.25rem;
		border-bottom: 1.5px solid var(--line);
	}
	a,
	button {
		min-height: 2.75rem;
		display: inline-flex;
		align-items: center;
		padding: 0 0.8rem;
		border: 0;
		background: none;
		color: var(--muted);
		font-size: 0.95rem;
		font-weight: 600;
		text-decoration: none;
	}
	a[aria-current] {
		color: var(--text);
		box-shadow: inset 0 -4px 0 var(--accent);
	}
	button {
		margin-left: auto;
		padding-right: 0;
	}
</style>

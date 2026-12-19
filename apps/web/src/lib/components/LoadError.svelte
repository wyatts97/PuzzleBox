<script lang="ts">
	/** Shown in place of a board that couldn't be loaded. `retry` loads it again, and removes this if that works. */
	let { retry }: { retry: () => Promise<void> } = $props();
	let trying = $state(false);
	let offline = $state(!navigator.onLine);

	async function again() {
		if (trying) return;
		trying = true;
		await retry();
		offline = !navigator.onLine;
		trying = false;
	}
</script>

<svelte:window ononline={again} onoffline={() => (offline = true)} />

<div class="error" role="alert">
	<p>
		{#if offline}You’re offline, and this puzzle isn’t saved on this device.{:else}Couldn’t load the puzzle. Check your connection and try again.{/if}
	</p>
	<button class="btn primary" aria-disabled={trying} onclick={again}>{trying ? 'Trying…' : 'Try again'}</button>
</div>

<style>
	.error {
		display: grid;
		justify-items: center;
		gap: 1rem;
		padding: 2rem 0;
		text-align: center;
	}
	p {
		margin: 0;
		max-width: 22rem;
		line-height: 1.5;
		color: var(--accent-text);
	}
	.btn {
		min-width: 9rem;
	}
</style>

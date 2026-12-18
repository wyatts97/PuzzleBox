<script lang="ts" generics="T extends string">
	/** A row of choices where exactly one is on. */
	let { options, value = $bindable(), label }: { options: ReadonlyArray<readonly [value: T, label: string]>; value: T; label: string } = $props();
</script>

<div class="segmented" role="group" aria-label={label}>
	{#each options as [v, text] (v)}
		<button class:on={value === v} aria-pressed={value === v} onclick={() => (value = v)}>{text}</button>
	{/each}
</div>

<style>
	.segmented {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		padding: var(--seg-pad);
		background: var(--seg-bg);
		border: 1.5px solid var(--outline);
		border-radius: var(--r-pill);
	}
	button {
		min-height: 2.5rem;
		padding: 0 0.4rem;
		border: 0;
		border-radius: var(--r-pill);
		background: var(--seg-btn);
		color: var(--text);
		font-family: var(--font-mono);
		font-size: 0.75rem;
		font-weight: 600;
		text-transform: var(--caps);
	}
	button + button {
		border-left: 1.5px solid var(--outline);
	}
	button.on {
		background: var(--seg-on);
		color: var(--seg-on-text);
		box-shadow: var(--sh-0);
	}
</style>

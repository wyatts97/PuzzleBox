<script lang="ts">
	import { formatTime } from '@puzzlebox/engine';
	import Icon from './Icon.svelte';

	/** A timed game's clock and its pause button. While paused, the page shows Paused.svelte instead of the board. */
	let { seconds, done, paused = $bindable() }: { seconds: number; done: boolean; paused: boolean } = $props();
</script>

<div class="clock">
	<span class="mono" role="timer" aria-label="Time">{formatTime(seconds)}</span>
	{#if !done}
		<button aria-label={paused ? 'Resume' : 'Pause'} onclick={() => (paused = !paused)}><Icon name={paused ? 'play' : 'pause'} size="1.25rem" /></button>
	{/if}
</div>

<style>
	.clock {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	span {
		font-size: 1rem;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	button {
		width: 2.6rem;
		height: 2.6rem;
		display: grid;
		place-items: center;
		padding: 0;
		border: 1.5px solid var(--outline);
		border-radius: var(--r-round);
		background: var(--surface);
		box-shadow: var(--sh-3);
		color: var(--text);
	}
</style>

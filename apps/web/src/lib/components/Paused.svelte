<script lang="ts">
	/** Stands in for the board while a timed game is paused, so the break can't be used to think. */
	let { resume }: { resume: () => void } = $props();
	const focus = (node: HTMLElement) => node.focus({ preventScroll: true });
</script>

<div class="paused box">
	<h2>Paused</h2>
	<p>The clock has stopped and the board is hidden.</p>
	<button class="btn primary" onclick={resume} use:focus>Resume</button>
</div>

<style>
	.paused {
		width: min(100%, 24rem);
		min-height: 18rem;
		display: grid;
		align-content: center;
		justify-items: center;
		gap: 0.5rem;
		padding: 1.5rem;
		text-align: center;
	}
	h2 {
		margin: 0;
		font-size: 1.5rem;
	}
	p {
		margin: 0 0 1rem;
		color: var(--muted);
	}
</style>

<script lang="ts">
	/** Line icon for a game, drawn in currentColor with ends and corners that follow the theme. */
	let { id, size = 24 }: { id: string; size?: number } = $props();
</script>

<svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
	{#if id === 'fiver'}
		<rect x="1.5" y="8" width="3.4" height="8" class="fill" />
		<rect x="6.1" y="8" width="3.4" height="8" class="fill accent" />
		<rect x="10.7" y="8" width="3.4" height="8" class="fill" />
		<rect x="15.3" y="8" width="3.4" height="8" class="fill dim" />
		<rect x="19.9" y="8" width="2.6" height="8" class="fill accent" />
	{:else if id === 'wordwheel'}
		<path d="M12 2l8.7 5v10L12 22l-8.7-5V7z" />
		<rect x="9" y="9" width="6" height="6" class="fill" />
	{:else if id === 'clusters'}
		<rect x="3" y="3" width="7.5" height="7.5" />
		<rect x="13.5" y="3" width="7.5" height="7.5" />
		<rect x="3" y="13.5" width="7.5" height="7.5" />
		<rect x="13.5" y="13.5" width="7.5" height="7.5" />
	{:else if id === 'foursides'}
		<rect x="4" y="4" width="16" height="16" />
		<rect x="10.5" y="2.5" width="3" height="3" />
		<rect x="18.5" y="10.5" width="3" height="3" />
		<rect x="10.5" y="18.5" width="3" height="3" />
		<rect x="2.5" y="10.5" width="3" height="3" />
	{:else if id === 'weave'}
		<path d="M3 20v-8h6V4h6v8h6v8" />
	{:else if id === 'spots'}
		<rect x="2" y="7" width="20" height="10" />
		<path d="M12 7v10" />
		<rect x="6" y="11" width="2" height="2" />
		<rect x="15" y="9" width="2" height="2" />
		<rect x="17.5" y="13" width="2" height="2" />
	{:else if id === 'pocket'}
		<rect x="3" y="3" width="18" height="18" />
		<path d="M9 3v18M15 3v18M3 9h18M3 15h18" />
	{:else if id === 'sudoku'}
		<rect x="3" y="3" width="18" height="18" />
		<path d="M9 3v18M15 3v18M3 9h18M3 15h18" class="thin" />
	{:else}
		<rect x="4" y="4" width="16" height="16" />
	{/if}
</svg>

<style>
	svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linejoin: var(--join);
		flex: none;
	}
	rect {
		rx: var(--icon-rx);
	}
	.fill {
		fill: currentColor;
		stroke: none;
	}
	.accent {
		fill: var(--icon-accent, currentColor);
	}
	.dim {
		opacity: 0.4;
	}
	.thin {
		stroke-width: 1;
	}
</style>

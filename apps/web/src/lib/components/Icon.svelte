<script lang="ts" module>
	export type IconName = 'arrow-right' | 'chevron-left' | 'chevron-right' | 'backspace' | 'buoy' | 'more-vert';
</script>

<script lang="ts">
	/**
	 * UI icons, drawn in currentColor with square ends to match the Ink theme.
	 * The app never uses emoji or symbol characters as icons: add a shape here instead.
	 */
	let { name, size = 20, label }: { name: IconName; size?: number | string; label?: string } = $props();
</script>

<svg
	class="icon"
	width={size}
	height={size}
	viewBox="0 0 24 24"
	role={label ? 'img' : undefined}
	aria-label={label}
	aria-hidden={label ? undefined : 'true'}
>
	{#if name === 'arrow-right'}
		<path d="M4 12h15M13 6l6 6-6 6" />
	{:else if name === 'chevron-left'}
		<path d="M15 5l-7 7 7 7" />
	{:else if name === 'chevron-right'}
		<path d="M9 5l7 7-7 7" />
	{:else if name === 'backspace'}
		<path d="M8 5h13v14H8l-6-7z" />
		<path d="M11.5 9l6 6M17.5 9l-6 6" />
	{:else if name === 'buoy'}
		<circle cx="12" cy="12" r="9" />
		<circle cx="12" cy="12" r="4" />
		<path d="M5.6 5.6l3.6 3.6M14.8 9.2l3.6-3.6M14.8 14.8l3.6 3.6M9.2 14.8l-3.6 3.6" />
	{:else if name === 'more-vert'}
		<rect x="10.5" y="3.5" width="3" height="3" class="fill" />
		<rect x="10.5" y="10.5" width="3" height="3" class="fill" />
		<rect x="10.5" y="17.5" width="3" height="3" class="fill" />
	{/if}
</svg>

<style>
	.icon {
		display: inline-block;
		flex: none;
		vertical-align: -0.15em;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: square;
		stroke-linejoin: miter;
	}
	.fill {
		fill: currentColor;
		stroke: none;
	}
</style>

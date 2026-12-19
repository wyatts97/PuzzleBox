<script lang="ts" module>
	export type IconName =
		| 'arrow-right'
		| 'chevron-left'
		| 'chevron-right'
		| 'backspace'
		| 'buoy'
		| 'more-vert'
		| 'pencil'
		| 'undo'
		| 'check'
		| 'cross'
		| 'rotate'
		| 'reset'
		| 'calendar'
		| 'trophy'
		| 'pause'
		| 'play'
		| 'lock'
		| 'alert';
</script>

<script lang="ts">
	/**
	 * UI icons, drawn in currentColor with ends that follow the theme.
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
	{:else if name === 'pencil'}
		<path d="M4 20l1-5L16 4l4 4L9 19z" />
		<path d="M13.5 6.5l4 4" />
	{:else if name === 'undo'}
		<path d="M9 5L4 10l5 5" />
		<path d="M4 10h10a6 6 0 010 12h-3" />
	{:else if name === 'check'}
		<path d="M4 12.5l5 5L20 6.5" />
	{:else if name === 'cross'}
		<path d="M6 6l12 12M18 6L6 18" />
	{:else if name === 'rotate'}
		<path d="M20 12a8 8 0 11-2.3-5.6" />
		<path d="M20 3.5v5h-5" />
	{:else if name === 'reset'}
		<path d="M4 12a8 8 0 102.3-5.6" />
		<path d="M4 3.5v5h5" />
	{:else if name === 'calendar'}
		<rect x="4" y="5.5" width="16" height="14.5" />
		<path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
	{:else if name === 'trophy'}
		<path d="M7.5 4h9v5.5a4.5 4.5 0 01-9 0z" />
		<path d="M7.5 5.5H4V7a3.5 3.5 0 003.6 3.5M16.5 5.5H20V7a3.5 3.5 0 01-3.6 3.5M12 14v5.5M8.5 20h7" />
	{:else if name === 'pause'}
		<path d="M8.5 5.5v13M15.5 5.5v13" />
	{:else if name === 'play'}
		<path d="M8 5l11 7-11 7z" />
	{:else if name === 'lock'}
		<rect x="5" y="11" width="14" height="9" />
		<path d="M8 11V8a4 4 0 018 0v3" />
	{:else if name === 'alert'}
		<path d="M12 4l9 16H3z" />
		<path d="M12 10v4M12 17v.01" />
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
		stroke-linecap: var(--cap);
		stroke-linejoin: var(--join);
	}
	.fill {
		fill: currentColor;
		stroke: none;
	}
</style>

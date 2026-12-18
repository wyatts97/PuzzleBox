<script lang="ts">
	/** A domino drawn as SVG: a tile shaped by the theme, round spots, a line across the middle. */
	let { a, b, vertical = false }: { a: number; b: number; vertical?: boolean } = $props();

	// Spot positions within one 10×10 half.
	const L = 2.6;
	const M = 5;
	const R = 7.4;
	const LAYOUT: Array<Array<[number, number]>> = [
		[],
		[[M, M]],
		[
			[L, L],
			[R, R]
		],
		[
			[L, L],
			[M, M],
			[R, R]
		],
		[
			[L, L],
			[R, L],
			[L, R],
			[R, R]
		],
		[
			[L, L],
			[R, L],
			[M, M],
			[L, R],
			[R, R]
		],
		[
			[L, L],
			[R, L],
			[L, M],
			[R, M],
			[L, R],
			[R, R]
		]
	];

	const spots = $derived([
		...LAYOUT[a],
		...LAYOUT[b].map(([x, y]) => (vertical ? [x, y + 10] : [x + 10, y]))
	]);
</script>

<svg class="domino" viewBox={vertical ? '0 0 10 20' : '0 0 20 10'} role="img" aria-label="{a} and {b}">
	<rect class="tile" x="0.4" y="0.4" rx="1.2" width={vertical ? 9.2 : 19.2} height={vertical ? 19.2 : 9.2} />
	{#if vertical}
		<path class="mid" d="M2 10h6" />
	{:else}
		<path class="mid" d="M10 2v6" />
	{/if}
	{#each spots as [x, y], i (i)}
		<circle cx={x} cy={y} r="1.05" />
	{/each}
</svg>

<style>
	.domino {
		display: block;
		width: 100%;
		height: 100%;
	}
	.tile {
		rx: var(--domino-rx);
		fill: var(--domino, var(--text));
		stroke: var(--domino-edge, var(--line));
		stroke-width: 0.8;
	}
	.mid {
		stroke: var(--domino-spot, var(--bg));
		stroke-width: 0.5;
		opacity: 0.6;
	}
	circle {
		fill: var(--domino-spot, var(--bg));
	}
</style>

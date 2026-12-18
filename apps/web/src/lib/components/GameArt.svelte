<script lang="ts" module>
	type Cell = [col: number, row: number];

	/** Fiver: n is near, h is a hit, m is a miss. */
	const FIVER = [
		['TRAIL', 'nnmmm'],
		['STORY', 'hnhhm'],
		['SPORT', 'hhhhh']
	].map(([word, marks]) => [...word].map((c, i) => ({ c, mark: marks[i] })));

	const WHEEL: [number, number, string][] = [
		[50, 14, 'R'],
		[81, 32, 'B'],
		[81, 68, 'L'],
		[50, 86, 'E'],
		[19, 68, 'M'],
		[19, 32, 'K']
	];

	const CLUSTERS = ['OAK', 'JAZZ', 'FIR', 'TIN', 'ZINC', 'ELM', 'SOUL', 'IRON', 'FOLK', 'GOLD', 'ASH', 'ROCK'];
	const PICKED = ['JAZZ', 'SOUL', 'FOLK'];

	const SIDES: [number, number, string][] = [29, 50, 71].flatMap((p, i): [number, number, string][] => [
		[p, 13, 'CAN'[i]],
		[87, p, 'DLE'[i]],
		[p, 87, 'STR'[i]],
		[13, p, 'IPO'[i]]
	]);

	const WEAVE = ['THRES', 'OCADN', 'KLOUI', 'WEMDR', 'BIATS'];
	const THREAD: Cell[] = [[0, 0], [1, 0], [2, 0], [3, 0], [2, 1], [3, 1]];
	const WORD: Cell[] = [[1, 1], [1, 2], [2, 2], [3, 2], [3, 3]];
	const at = (n: number) => 14 + n * 18;
	const trail = (cells: Cell[]) => `M${cells.map(([c, r]) => `${at(c)} ${at(r)}`).join('L')}`;
	const has = (cells: Cell[], c: number, r: number) => cells.some(([x, y]) => x === c && y === r);

	const REGIONS = ['0011', '0231', '4233'];
	/** The outline, plus a line wherever two regions meet. */
	const BORDERS =
		'M6 18h88v66h-88z' +
		REGIONS.flatMap((row, r) =>
			[...row].map(
				(k, c) =>
					(c < 3 && row[c + 1] !== k ? `M${28 + c * 22} ${18 + r * 22}v22` : '') +
					(r < 2 && REGIONS[r + 1][c] !== k ? `M${6 + c * 22} ${40 + r * 22}h22` : '')
			)
		).join('');
	const TAGS: [number, number, string][] = [
		[24, 56, '6'],
		[46, 57, '9'],
		[2, 78, '4']
	];
	/** Centres of the spots on the two dominoes: 5 and 3 lying flat, 2 and 4 standing. */
	const FIVE = [[-4, -4], [4, -4], [0, 0], [-4, 4], [4, 4]];
	const PIPS = [
		...FIVE.map(([x, y]) => [17 + x, 29 + y]),
		...[FIVE[0], FIVE[2], FIVE[4]].map(([x, y]) => [39 + x, 29 + y]),
		...[FIVE[0], FIVE[4]].map(([x, y]) => [83 + x, 29 + y]),
		...FIVE.filter(([x]) => x).map(([x, y]) => [83 + x, 51 + y])
	];

	const POCKET = ['#.S.#', '..U..', 'PAPER', '..E..', '#.R..'];

	const SUDOKU = ['100101010', '011000101', '000110001', '101001010', '010111100', '001100011', '110010100', '000101010', '011010001'].flatMap(
		(row, r) => [...row].flatMap((on, c) => (on === '1' ? [{ r, c, n: ((r * 3 + Math.floor(r / 3) + c) % 9) + 1 }] : []))
	);
	const lines = (from: number, step: number, count: number, length: number, keep: (i: number) => boolean) =>
		Array.from({ length: count - 1 }, (_, i) => i + 1)
			.filter(keep)
			.map((i) => `M${from + i * step} ${from}v${length}M${from} ${from + i * step}h${length}`)
			.join('');
</script>

<script lang="ts">
	/**
	 * A small drawing of a game's board for its home card. The puzzles are made up, never today's.
	 * It fills its box. In Cozy Modern the card sets --tint and --deep, the game's pastel and its partner.
	 */
	let { id }: { id: string } = $props();
</script>

{#snippet letter(x: number, y: number, size: number, text: string | number, kind = '')}
	<text {x} y={y + size * 0.35} font-size={size} class={kind}>{text}</text>
{/snippet}

{#snippet tile(x: number, y: number, size: number, text: string, kind = '')}
	<rect x={x - size / 2} y={y - size / 2} width={size} height={size} class="shade" />
	<rect x={x - size / 2} y={y - size / 2} width={size} height={size} class="tile {kind}" />
	{@render letter(x, y, size * 0.56, text, kind)}
{/snippet}

<svg aria-hidden="true" viewBox="0 0 100 100">
	{#if id === 'fiver'}
		{#each FIVER as row, r (r)}
			{#each row as { c, mark }, i (i)}
				<rect x={3 + i * 19.2} y={22 + r * 19.2} width="17" height="17" class="mark {mark}" />
				{@render letter(11.5 + i * 19.2, 30.5 + r * 19.2, 10.5, c, mark)}
			{/each}
		{/each}
	{:else if id === 'wordwheel'}
		<path d="M50 14L81 32V68L50 86L19 68V32Z" class="wire" />
		<path d="M50 50V14M50 50L81 32M50 50L81 68M50 50V86M50 50L19 68M50 50L19 32" class="wire spokes" />
		{#each WHEEL as [x, y, c] (c)}{@render tile(x, y, 22, c)}{/each}
		{@render tile(50, 50, 22, 'A', 'hot')}
	{:else if id === 'clusters'}
		<rect x="5" y="9" width="90" height="18.5" class="bar" />
		{@render letter(50, 18.2, 9, 'COLORS', 'bar')}
		{#each CLUSTERS as word, i (word)}
			{@const x = 5 + (i % 4) * 23.2}
			{@const y = 30.4 + Math.floor(i / 4) * 21.4}
			{@const kind = PICKED.includes(word) ? 'hot' : ''}
			<rect {x} {y} width="20.4" height="18.5" class="tile {kind}" />
			{@render letter(x + 10.2, y + 9.2, 6.6, word, kind)}
		{/each}
	{:else if id === 'foursides'}
		<rect x="13" y="13" width="74" height="74" class="wire frame" />
		<path d="M29 13L87 50L71 87L13 29L71 13" class="chain" />
		{#each SIDES as [x, y, c] (c)}{@render tile(x, y, 16, c)}{/each}
	{:else if id === 'weave'}
		{#each [{ cells: WORD, kind: 'word' }, { cells: THREAD, kind: 'thread' }] as { cells, kind } (kind)}
			<path d={trail(cells)} class="trail {kind}" />
			{#each cells as [c, r] (`${c},${r}`)}<rect x={at(c) - 6.8} y={at(r) - 6.8} width="13.6" height="13.6" class="stop {kind}" />{/each}
		{/each}
		{#each WEAVE as row, r (r)}
			{#each row as c, i (i)}{@render letter(at(i), at(r), 10.5, c, has(THREAD, i, r) ? 'thread' : has(WORD, i, r) ? 'word' : 'loose')}{/each}
		{/each}
	{:else if id === 'spots'}
		{#each REGIONS as row, r (r)}
			{#each row as k, c (c)}<rect x={6 + c * 22} y={18 + r * 22} width="22.2" height="22.2" class="region r{k}" />{/each}
		{/each}
		<path d={BORDERS} class="borders" />
		{#each [{ x: 8.5, w: 39, h: 17, mid: 'M28 23.5v11' }, { x: 74.5, w: 17, h: 39, mid: 'M77.5 40h11' }] as d (d.x)}
			<rect x={d.x} y="20.5" width={d.w} height={d.h} class="shade domino" />
			<rect x={d.x} y="20.5" width={d.w} height={d.h} class="domino" />
			<path d={d.mid} class="mid" />
		{/each}
		{#each PIPS as [x, y], i (i)}<circle cx={x} cy={y} r="1.6" />{/each}
		{#each TAGS as [x, y, n] (n)}
			<rect {x} {y} width="11" height="10" class="tag" />
			{@render letter(x + 5.5, y + 5, 7.5, n, 'tag')}
		{/each}
	{:else if id === 'pocket'}
		<rect x="6" y="6" width="88" height="88" class="shade sheet" />
		<rect x="6" y="6" width="88" height="88" class="sheet" />
		<rect x="6" y="41.2" width="88" height="17.6" class="row" />
		<rect x="76.4" y="41.2" width="17.6" height="17.6" class="here" />
		{#each POCKET as row, r (r)}
			{#each row as c, i (i)}
				{#if c === '#'}
					<rect x={6 + i * 17.6} y={6 + r * 17.6} width="17.6" height="17.6" class="block" />
				{:else if c !== '.'}
					{@render letter(14.8 + i * 17.6, 14.8 + r * 17.6, 11, c, r === 2 && i === 4 ? 'hot' : '')}
				{/if}
			{/each}
		{/each}
		<path d={lines(6, 17.6, 5, 88, () => true)} class="rules" />
		<rect x="6" y="6" width="88" height="88" class="sheet edge" />
	{:else if id === 'sudoku'}
		<rect x="5" y="5" width="90" height="90" class="shade sheet" />
		<rect x="5" y="5" width="90" height="90" class="sheet" />
		<rect x="35" y="35" width="30" height="30" class="row" />
		<rect x="45" y="45" width="10" height="10" class="here" />
		<path d={lines(5, 10, 9, 90, (i) => i % 3 > 0)} class="rules thin" />
		<path d={lines(5, 10, 9, 90, (i) => i % 3 === 0)} class="boxes" />
		{#each SUDOKU as { r, c, n } (`${r},${c}`)}{@render letter(10 + c * 10, 10 + r * 10, 7.6, n, r === 4 && c === 4 ? 'hot' : '')}{/each}
		<rect x="5" y="5" width="90" height="90" class="sheet edge" />
	{/if}
</svg>

<style>
	/* Ink Classic. On the red card, --art-on is a colour that shows up for anything drawn straight on it. */
	svg {
		--wire: var(--art-on, var(--text));
		--chain: var(--art-on, var(--accent));
		--thread: var(--art-on, var(--accent));
		--on-thread: var(--art-thread, #fff);
		--word: var(--art-word, var(--text));
		--on-word: var(--art-on, var(--bg));
		--mark: var(--text);
		--on-mark: var(--bg);
		--mark-edge: var(--art-edge, none);
		--hot: var(--accent);
		--on-hot: #fff;
		--rx: 0px;
		--rx-sheet: 0px;
		--edge: var(--text);
		--shade: translate(2px, 2px);
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
		color: var(--text);
	}
	text {
		font-family: var(--font-display);
		font-weight: 700;
		text-anchor: middle;
		fill: var(--text);
	}
	rect {
		rx: var(--rx);
	}
	.shade {
		fill: var(--shadow);
		transform: var(--shade);
	}
	.tile {
		fill: var(--surface);
		stroke: var(--edge);
		stroke-width: 1.3;
	}
	.tile.hot,
	.here {
		fill: var(--hot);
	}
	.mark {
		stroke: var(--mark-edge);
		stroke-width: 1.3;
	}
	text.hot {
		fill: var(--on-hot);
	}
	.bar {
		fill: var(--mark);
	}
	text.bar {
		fill: var(--on-mark);
	}
	.stop.thread {
		fill: var(--thread);
	}
	text.thread {
		fill: var(--on-thread);
	}
	.stop.word {
		fill: var(--word);
	}
	text.word {
		fill: var(--on-word);
	}
	text.loose {
		fill: var(--wire);
	}
	.mark.h {
		fill: var(--hit);
	}
	text.h {
		fill: var(--hit-text);
	}
	.mark.n {
		fill: var(--near);
	}
	text.n {
		fill: var(--near-text);
	}
	.mark.m {
		fill: var(--miss);
	}
	text.m {
		fill: var(--miss-text);
	}
	.wire,
	.chain,
	.trail,
	.borders,
	.rules,
	.boxes {
		fill: none;
		stroke: var(--wire);
		stroke-width: 1.4;
	}
	.spokes {
		stroke-dasharray: 2.5 2.5;
	}
	.frame {
		rx: var(--rx-sheet);
	}
	.chain {
		stroke: var(--chain);
		stroke-width: 3;
		stroke-linejoin: var(--join);
	}
	.trail {
		stroke: var(--word);
		stroke-width: 4.5;
	}
	.trail.thread {
		stroke: var(--thread);
	}
	.region {
		rx: 0;
	}
	.r0 {
		fill: var(--t3);
	}
	.r1 {
		fill: var(--t5);
	}
	.r2 {
		fill: var(--t2);
	}
	.r3 {
		fill: var(--t0);
	}
	.r4 {
		fill: var(--t4);
	}
	.borders {
		stroke: var(--text);
		stroke-width: 1.8;
	}
	.domino {
		rx: 1px;
	}
	.domino:not(.shade) {
		fill: var(--domino, var(--text));
	}
	.mid {
		stroke: var(--domino-spot, var(--bg));
		stroke-width: 0.9;
		opacity: 0.6;
	}
	circle {
		fill: var(--domino-spot, var(--bg));
	}
	rect.tag {
		fill: var(--surface);
		stroke: var(--edge);
		stroke-width: 1.1;
	}
	.sheet {
		rx: var(--rx-sheet);
	}
	.sheet:not(.shade, .edge) {
		fill: var(--surface);
	}
	.edge {
		fill: none;
		stroke: var(--edge);
		stroke-width: 1.8;
	}
	.row,
	.here,
	.block {
		rx: 0;
	}
	.row {
		fill: color-mix(in srgb, var(--border) 65%, var(--surface));
	}
	.block {
		fill: var(--block);
	}
	.rules {
		stroke: var(--grid-line);
		stroke-width: 1;
	}
	.rules.thin {
		stroke: var(--border);
		stroke-width: 0.7;
	}

	/* Cozy Modern: rounded, no outlines, and each game in its own colour. */
	:global([data-style='cozy']) svg {
		--wire: var(--deep);
		--chain: var(--deep);
		--thread: var(--deep);
		--on-thread: var(--on-deep);
		--word: var(--surface);
		--on-word: var(--text);
		--mark: var(--deep);
		--on-mark: var(--on-deep);
		--mark-edge: none;
		--hot: var(--deep);
		--on-hot: var(--on-deep);
		--rx: 4px;
		--rx-sheet: 6px;
		--edge: transparent;
		--shade: translate(0, 1.6px);
	}
	:global([data-style='cozy']) text {
		font-weight: 800;
	}
	:global([data-style='cozy']) .stop {
		display: none;
	}
	:global([data-style='cozy']) .trail {
		stroke-width: 13;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	:global([data-style='cozy']) text.loose {
		fill: var(--text);
	}
	:global([data-style='cozy']) .r1 {
		fill: var(--t4);
	}
	:global([data-style='cozy']) .r4 {
		fill: var(--t1);
	}
	:global([data-style='cozy']) .borders {
		stroke: var(--tint);
		stroke-width: 3;
	}
	:global([data-style='cozy']) .domino {
		rx: 4px;
	}
	:global([data-style='cozy']) rect.tag {
		rx: 5px;
		fill: var(--deep);
	}
	:global([data-style='cozy']) text.tag {
		fill: var(--on-deep);
	}
	:global([data-style='cozy']) .row {
		fill: var(--tint);
		opacity: 0.55;
	}
	:global([data-style='cozy']) .rules {
		stroke: var(--border);
	}
	:global([data-style='cozy']) .boxes {
		stroke: var(--deep);
	}
	/* Corner squares follow the sheet's rounded corners. */
	:global([data-style='cozy']) .block,
	:global([data-style='cozy']) .here {
		rx: 2px;
	}
</style>

<script lang="ts">
	import {
		isPangram,
		ruleLabel,
		spotsValues,
		WEAVE_COLS,
		WEAVE_ROWS,
		type ClusterGroup,
		type PocketPublic,
		type SidesPublic,
		type SpotsPlacement,
		type SpotsPublic,
		type SudokuPublic,
		type WeavePublic,
		type WheelPublic
	} from '@puzzlebox/engine';
	import Domino from './Domino.svelte';

	/** A puzzle as the admin sees it: the board as players get it, and the answer only when asked for. */
	let { game, pub, solution, answer }: { game: string; pub: Record<string, any>; solution: Record<string, any>; answer: boolean } = $props();

	const kind = $derived(game.split('-')[0]);
	const wheel = $derived(pub as WheelPublic);
	const sides = $derived(pub as SidesPublic);
	const weave = $derived(pub as WeavePublic);
	const pocket = $derived(pub as PocketPublic);
	const sudoku = $derived(pub as SudokuPublic);
	const spots = $derived(pub as SpotsPublic);
	const groups = $derived((solution.groups ?? []) as ClusterGroup[]);

	const numbers = $derived(kind === 'pocket' ? new Map(pocket.clues.map((c) => [c.cells[0], c.n])) : new Map<number, number>());
	const clues = $derived(
		kind === 'pocket' ? (['across', 'down'] as const).map((dir) => ({ dir, list: pocket.clues.filter((c) => c.dir === dir) })) : []
	);

	const regionOf = $derived(new Map(kind === 'spots' ? spots.regions.flatMap((r, i) => r.cells.map((c) => [c, i] as const)) : []));
	const values = $derived(kind === 'spots' && answer ? spotsValues(spots, solution.placements as SpotsPlacement[]) : new Map<number, number>());
	/** Lines between a square and its neighbours: thick where the region changes, faint inside one. */
	function edges(c: number): string {
		const W = spots.width;
		const on = new Set(spots.cells);
		const line = (n: number, inside: boolean) =>
			inside && on.has(n) && regionOf.get(n) === regionOf.get(c) && regionOf.has(c) ? '1px dashed var(--muted)' : '2px solid var(--line)';
		return `border-top: ${line(c - W, c >= W)}; border-left: ${line(c - 1, c % W > 0)}; border-right: ${line(c + 1, c % W < W - 1)}; border-bottom: ${line(c + W, true)}`;
	}

	const points = (path: number[]) => path.map((c) => `${(c % WEAVE_COLS) + 0.5},${Math.floor(c / WEAVE_COLS) + 0.5}`).join(' ');
	const cell = (letter: string) => letter.toUpperCase();
</script>

<div class="preview">
	{#if kind === 'fiver'}
		<div class="row" role="img" aria-label={answer ? `The word is ${solution.answer}` : 'Five hidden letters'}>
			{#each Array(5) as _, i (i)}<span class="tile" class:on={answer}>{answer ? cell(solution.answer[i]) : ''}</span>{/each}
		</div>
	{:else if kind === 'wordwheel'}
		<div class="row">
			<span class="tile on" title="Centre letter">{cell(wheel.center)}</span>
			{#each wheel.outer as l (l)}<span class="tile">{cell(l)}</span>{/each}
		</div>
		<p>{wheel.count} words worth {wheel.maxScore} points, plus {wheel.bonus.length} bonus words. The first letter is the centre one.</p>
		{#if answer}
			<ul class="words">{#each solution.words as w (w)}<li class:strong={isPangram(w)}>{w}</li>{/each}</ul>
			{#if solution.bonus?.length}
				<h3>Bonus words</h3>
				<ul class="words">{#each solution.bonus as w (w)}<li>{w}</li>{/each}</ul>
			{/if}
		{/if}
	{:else if kind === 'clusters'}
		{#if answer}
			<dl>
				{#each groups as g (g.title)}<div class="box"><dt>{g.title}</dt><dd>{g.words.join(', ')}</dd></div>{/each}
			</dl>
		{:else}
			<ul class="sixteen">{#each pub.words as w (w)}<li class="box">{w}</li>{/each}</ul>
		{/if}
	{:else if kind === 'foursides'}
		<dl class="plain">
			{#each ['Top', 'Right', 'Bottom', 'Left'] as side, s (side)}
				<div><dt>{side}</dt><dd class="row">{#each sides.sides[s] as l (l)}<span class="tile small">{cell(l)}</span>{/each}</dd></div>
			{/each}
		</dl>
		<p>{sides.count} words fit. Par is {sides.par} words.</p>
		{#if answer}<p>Solves in two: <strong>{solution.pair.join(', then ')}</strong></p>{/if}
	{:else if kind === 'weave'}
		<p>Theme: <strong>{weave.clue}</strong>, {weave.count} words</p>
		<div class="weave">
			{#if answer}
				<svg viewBox="0 0 {WEAVE_COLS} {WEAVE_ROWS}" aria-hidden="true">
					{#each solution.paths as path, i (i)}<polyline class:thread={i === 0} points={points(path)} />{/each}
				</svg>
			{/if}
			{#each weave.letters.split('') as l, i (i)}<span>{cell(l)}</span>{/each}
		</div>
		{#if answer}<ul class="words">{#each solution.words as w, i (w)}<li class:strong={i === 0}>{w}</li>{/each}</ul>{/if}
	{:else if kind === 'pocket'}
		<div class="grid five">
			{#each pocket.blocks.split('') as b, i (i)}
				<span class:block={b === '#'}>{#if numbers.get(i)}<small>{numbers.get(i)}</small>{/if}{answer && b !== '#' ? cell(solution.grid[i]) : ''}</span>
			{/each}
		</div>
		<div class="clues">
			{#each clues as { dir, list } (dir)}
				<div>
					<h3>{dir === 'across' ? 'Across' : 'Down'}</h3>
					<ol>
						{#each list as c (c.n)}
							<li>
								<b>{c.n}</b>
								<span>{c.text}{#if answer}<em>{c.cells.map((i) => solution.grid[i]).join('').toUpperCase()}</em>{/if}</span>
							</li>
						{/each}
					</ol>
				</div>
			{/each}
		</div>
	{:else if kind === 'sudoku'}
		<div class="grid nine">
			{#each sudoku.givens.split('') as d, i (i)}
				<span class:right={i % 9 === 2 || i % 9 === 5} class:under={Math.floor(i / 9) === 2 || Math.floor(i / 9) === 5} class:filled={d === '.'}>
					{d !== '.' ? d : answer ? solution.grid[i] : ''}
				</span>
			{/each}
		</div>
		<p>{sudoku.givens.replaceAll('.', '').length} squares are filled in.</p>
	{:else if kind === 'spots'}
		<div class="spots" style="--cols: {spots.width}; --rows: {spots.height}">
			{#each spots.cells as c (c)}
				{@const r = regionOf.get(c)}
				<span
					style="grid-area: {Math.floor(c / spots.width) + 1} / {(c % spots.width) + 1}; {edges(c)}; background: {r === undefined ? 'var(--surface)' : `var(--t${r % 6})`}"
				>
					{#if r !== undefined && Math.min(...spots.regions[r].cells) === c}<small>{ruleLabel(spots.regions[r].rule)}</small>{/if}
					{values.get(c) ?? ''}
				</span>
			{/each}
		</div>
		<div class="dominoes">
			{#each spots.dominoes as [a, b], i (i)}<span role="img" aria-label="{a} and {b}"><Domino {a} {b} /></span>{/each}
		</div>
	{/if}
</div>

<style>
	.preview {
		width: 100%;
		display: grid;
		justify-items: start;
		gap: 0.9rem;
	}
	p,
	h3,
	dl,
	dd {
		margin: 0;
	}
	h3 {
		font-size: 0.85rem;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.tile {
		width: 2.75rem;
		aspect-ratio: 1;
		display: grid;
		place-items: center;
		border: 1.5px solid var(--rule);
		border-radius: var(--r-s);
		background: var(--surface);
		font-family: var(--font-display);
		font-size: 1.3rem;
		font-weight: 700;
	}
	.tile.small {
		width: 2.2rem;
		font-size: 1.05rem;
	}
	.tile.on {
		background: var(--solid);
		color: var(--solid-text);
	}
	.words {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0.2rem 0.9rem;
		font-size: 0.95rem;
	}
	.strong {
		font-weight: 700;
		color: var(--accent-text);
	}
	.sixteen {
		list-style: none;
		width: 100%;
		max-width: 30rem;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.4rem;
	}
	.sixteen li {
		min-height: 3rem;
		display: grid;
		place-items: center;
		padding: 0.2rem;
		font-size: 0.8rem;
		font-weight: 600;
		text-align: center;
		overflow-wrap: anywhere;
	}
	dl {
		width: 100%;
		max-width: 30rem;
		display: grid;
		gap: 0.5rem;
	}
	dl .box {
		padding: 0.6rem 0.8rem;
	}
	dt {
		font-weight: 700;
	}
	.plain div {
		display: grid;
		grid-template-columns: 5rem auto;
		align-items: center;
		justify-content: start;
	}
	.plain dt {
		font-weight: 500;
		color: var(--muted);
	}
	.weave {
		position: relative;
		width: min(100%, 18rem);
		display: grid;
		grid-template-columns: repeat(6, 1fr);
	}
	.weave span {
		position: relative;
		aspect-ratio: 1;
		display: grid;
		place-items: center;
		font-family: var(--font-display);
		font-size: 1.15rem;
		font-weight: 700;
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	polyline {
		fill: none;
		stroke: color-mix(in srgb, var(--text) 25%, transparent);
		stroke-width: 0.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	polyline.thread {
		stroke: color-mix(in srgb, var(--accent) 45%, transparent);
	}
	.grid {
		display: grid;
		border: 2px solid var(--line);
		background: var(--surface);
	}
	.grid span {
		position: relative;
		aspect-ratio: 1;
		display: grid;
		place-items: center;
		border: 0.5px solid var(--muted);
		font-family: var(--font-display);
		font-weight: 700;
	}
	.five {
		width: min(100%, 17rem);
		grid-template-columns: repeat(5, 1fr);
		font-size: 1.5rem;
	}
	.five small {
		position: absolute;
		top: 0.15rem;
		left: 0.25rem;
		font-family: var(--font-mono);
		font-size: 0.65rem;
		line-height: 1;
	}
	.five .block {
		background: var(--block);
	}
	.nine {
		width: min(100%, 21rem);
		grid-template-columns: repeat(9, 1fr);
		font-size: 1.15rem;
	}
	.nine .filled {
		color: var(--accent-text);
		font-weight: 500;
	}
	.nine .right {
		border-right: 2px solid var(--line);
	}
	.nine .under {
		border-bottom: 2px solid var(--line);
	}
	.clues {
		width: 100%;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		gap: 1rem 2rem;
	}
	ol {
		list-style: none;
		margin: 0.3rem 0 0;
		padding: 0;
		display: grid;
		gap: 0.4rem;
	}
	ol li {
		display: grid;
		grid-template-columns: 1.3rem 1fr;
		font-size: 0.95rem;
		line-height: 1.4;
	}
	em {
		margin-left: 0.5rem;
		font-style: normal;
		font-weight: 700;
		color: var(--accent-text);
	}
	.spots {
		--size: min(3.2rem, calc(88vw / var(--cols)));
		display: grid;
		grid-template-columns: repeat(var(--cols), var(--size));
		grid-template-rows: repeat(var(--rows), var(--size));
	}
	.spots span {
		position: relative;
		display: grid;
		/* Low in the square, clear of the rule in its corner. */
		place-items: end center;
		padding-bottom: 0.15rem;
		font-family: var(--font-display);
		font-size: 1.3rem;
		font-weight: 700;
	}
	.spots small {
		position: absolute;
		top: 0;
		left: 0;
		padding: 0.05rem 0.25rem;
		background: var(--text);
		color: var(--bg);
		font-family: var(--font-mono);
		font-size: 0.7rem;
		line-height: 1.3;
	}
	.dominoes {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
	}
	.dominoes span {
		width: 3.6rem;
	}
</style>

<script lang="ts">
	import { onMount } from 'svelte';
	import { CLUSTERS_MISTAKES, WEAVE_MIN_WORD, WEAVE_PER_HINT, FIVER_GUESSES, FIVER_LENGTH, PANGRAM_BONUS, SIDES_MIN, SIDES_PAR, WHEEL_MIN, WHEEL_RANKS } from '@puzzlebox/engine';

	/** Rules sheet for one game. Opened from the ? button in the header. */
	let { game, onclose }: { game: string; onclose: () => void } = $props();

	let closeBtn: HTMLButtonElement | undefined = $state();

	// A guess of SHORE against SALON: S right spot, O wrong spot, the rest not in the word.
	const EXAMPLE = [
		{ ch: 's', mark: 'hit' },
		{ ch: 'h', mark: 'miss' },
		{ ch: 'o', mark: 'near' },
		{ ch: 'r', mark: 'miss' },
		{ ch: 'e', mark: 'miss' }
	];

	onMount(() => {
		const opener = document.activeElement as HTMLElement | null;
		closeBtn?.focus();
		// Capture keys before the game's own keyboard handler sees them, so typing doesn't play behind the sheet.
		const onKey = (e: KeyboardEvent) => {
			e.stopPropagation();
			if (e.key === 'Escape') onclose();
		};
		window.addEventListener('keydown', onKey, { capture: true });
		return () => {
			window.removeEventListener('keydown', onKey, { capture: true });
			opener?.focus();
		};
	});
</script>

<div class="sheet-backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && onclose()}>
	<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="how-title">
		<div class="head">
			<h2 id="how-title">How to play</h2>
			<button class="close box" bind:this={closeBtn} onclick={onclose} aria-label="Close">
				<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" /></svg>
			</button>
		</div>

		{#if game === 'fiver'}
			<p class="lead">Guess the hidden {FIVER_LENGTH}-letter word in {FIVER_GUESSES} tries.</p>
			<ul class="rules">
				<li>Each guess must be a real {FIVER_LENGTH}-letter word. Press <span class="kbd">Enter</span> to check it.</li>
				<li>After each guess, the tiles change colour to show how close you were.</li>
			</ul>

			<h3>What the colours mean</h3>
			<div class="example" role="img" aria-label="Example guess SHORE: S is in the right spot, O is in the word but in a different spot, and H, R and E are not in the word">
				{#each EXAMPLE as t, i (i)}<span class="tile {t.mark}">{t.ch}</span>{/each}
			</div>
			<dl class="legend">
				<div>
					<dt><span class="tile hit small">s</span></dt>
					<dd><strong><span class="only-ink">Ink</span><span class="only-cozy">Teal</span>:</strong> the letter is in the word and in the right spot.</dd>
				</div>
				<div>
					<dt><span class="tile near small">o</span></dt>
					<dd><strong><span class="only-ink">Red</span><span class="only-cozy">Peach</span>:</strong> the letter is in the word, but in a different spot.</dd>
				</div>
				<div>
					<dt><span class="tile miss small">e</span></dt>
					<dd><strong><span class="only-ink">Grey</span><span class="only-cozy">Sand</span>:</strong> the letter isn’t in the word (or not as many times as you used it).</dd>
				</div>
			</dl>
			<p class="note">
				Letters can repeat. The keyboard keys take the same colours, so you can see which letters are left.
			</p>
		{:else if game === 'wordwheel'}
			<p class="lead">Make as many words as you can from the seven letters.</p>
			<ul class="rules">
				<li>Words must be at least {WHEEL_MIN} letters long.</li>
				<li>Every word must use the <strong class="red">red centre letter</strong>.</li>
				<li>Letters can be used more than once.</li>
				<li>Tap the letters or type, then press <span class="kbd">Enter</span>. Shuffle the outer letters with the shuffle button or the space bar.</li>
			</ul>

			<h3>Scoring</h3>
			<ul class="rules">
				<li>A {WHEEL_MIN}-letter word scores 1 point. Longer words score 1 point for each extra letter.</li>
				<li>
					A <strong class="red">pangram</strong> uses all seven letters and earns a {PANGRAM_BONUS}-point bonus. It shows in red in
					your word list.
				</li>
				<li>Less common words are <strong>bonus words</strong>. They score the same, but you don’t need them for the word count or any rank.</li>
			</ul>

			<h3>Ranks</h3>
			<p class="note">Your rank grows with your score. Tap the rank bar to see how many points each one needs.</p>
			<ol class="ranks">
				{#each WHEEL_RANKS as [name] (name)}<li>{name}</li>{/each}
			</ol>
		{:else if game === 'foursides'}
			<p class="lead">Use all twelve letters around the square, in as few words as you can.</p>
			<ul class="rules">
				<li>Tap letters (or type) to spell words of {SIDES_MIN} or more letters.</li>
				<li><strong>Two letters in a row can’t come from the same side.</strong> Jump across or around the square instead.</li>
				<li>Each new word starts with the <strong class="red">last letter</strong> of the word before, so words chain together.</li>
				<li>Letters can be used more than once.</li>
				<li>
					<span class="kbd">Delete</span> past the first letter reopens your previous word. <span class="kbd">Restart</span> clears them
					all.
				</li>
			</ul>

			<h3>Scoring</h3>
			<ul class="rules">
				<li>You’re done when every letter has been used at least once. Used letters fill in solid.</li>
				<li>
					Par is {SIDES_PAR} words. Every puzzle can be solved in 2, and fewer words score more: 2 words earn 6 points, 3 earn 5, down to
					1 point.
				</li>
			</ul>
		{:else if game === 'pocket'}
			<p class="lead">Fill the 5×5 grid so every across and down answer matches its clue.</p>
			<ul class="rules">
				<li>Tap a square to pick it. Tap it again, or press <span class="kbd">Space</span>, to switch between across and down.</li>
				<li>The bar under the grid shows the current clue. Use its arrows, <span class="kbd">Tab</span> or <span class="kbd">Enter</span> to move between clues.</li>
				<li>Type to fill squares. The cursor moves on to the next empty square for you.</li>
				<li>A clue ending in “(2 wds)” has a two-word answer, written without the space.</li>
			</ul>

			<h3>Stuck? Use the life preserver</h3>
			<ul class="rules">
				<li><strong>Autocheck</strong> marks wrong letters in <strong class="red">red with a slash</strong> as you type, and locks in right ones.</li>
				<li><strong>Check</strong> a square, word or the whole puzzle once. <strong>Reveal</strong> fills in the answer; revealed squares get a red corner.</li>
				<li>Any help still counts as solved, but your time ranks after clean solves on the leaderboard.</li>
			</ul>
			<p class="note">The clock pauses while the app is in the background.</p>
		{:else if game === 'clusters'}
			<p class="lead">Sort sixteen words into four groups of four that share something.</p>
			<ul class="rules">
				<li>Tap four words, then press <span class="kbd">Submit</span>. Tap a word again to let it go.</li>
				<li>Some words look like they fit two groups. There is only one way to place all sixteen.</li>
				<li>“One away” means three of your four belong together.</li>
				<li>You can make {CLUSTERS_MISTAKES - 1} mistakes. The next one ends the game.</li>
			</ul>

			<h3>What the groups are like</h3>
			<ul class="rules">
				<li>
					<span class="only-ink">Groups go from straightforward (paper) through sand and <strong class="red">red</strong> to wordplay (ink).</span>
					<span class="only-cozy">Groups go from straightforward (green) through peach and lilac to wordplay (teal).</span>
				</li>
				<li>“___ ball” means a word that goes in the gap, like foot or snow. “Hidden animals” means one is spelled out inside each word.</li>
			</ul>
			<p class="note">A perfect game scores 5 points. Each mistake costs one.</p>
		{:else if game === 'weave'}
			<p class="lead">Find the words that fit today’s theme. Together they use every letter once.</p>
			<ul class="rules">
				<li>Drag through touching letters, in any direction including diagonally, then let go.</li>
				<li>Or tap letters one at a time, and tap the last one again to finish the word.</li>
				<li>
					One word, the <strong class="red">thread</strong>, names the theme and runs from one side of the grid to the opposite side. It
					turns red.
				</li>
			</ul>

			<h3>Hints</h3>
			<ul class="rules">
				<li>
					Other words of {WEAVE_MIN_WORD} letters or more don’t use up the grid, but every {WEAVE_PER_HINT} you find earn a hint.
				</li>
				<li>A hint outlines the letters of one theme word. You still have to trace it.</li>
				<li>Solves with hints rank after solves without them on the leaderboard.</li>
			</ul>
			<p class="note">The clock pauses while the app is in the background.</p>
		{:else if game === 'sudoku'}
			<p class="lead">Fill the grid so every row, column and 3×3 box holds the digits 1 to 9 once each.</p>
			<ul class="rules">
				<li>Tap a square, then a digit. Tap the same digit again to clear it. On a keyboard, type digits and move with the arrows.</li>
				<li>
					Turn on <strong>Notes</strong> (or press <span class="kbd">N</span>) to pencil in small candidates. Placing a digit clears it from
					the notes around it.
				</li>
				<li>A digit that repeats in its row, column or box is <strong class="red">underlined in red</strong>.</li>
				<li>There are three puzzles a day: Easy, Medium and Hard. Each has its own leaderboard.</li>
				<li>Every puzzle can be solved by logic alone, with no guessing.</li>
			</ul>

			<h3>Stuck? Use the life preserver</h3>
			<ul class="rules">
				<li><strong>Autocheck</strong> marks wrong digits with a <strong class="red">red slash</strong>.</li>
				<li><strong>Check</strong> a square or the whole grid once, or <strong>Reveal</strong> the answer; revealed squares get a red corner.</li>
				<li>Any help still counts as solved, but your time ranks after clean solves on the leaderboard.</li>
			</ul>
		{:else if game === 'spots'}
			<p class="lead">Put every domino on the board so each coloured region keeps its rule. There's an easy, a medium and a hard board every day.</p>
			<ul class="rules">
				<li>Drag a domino onto the board. A dashed outline shows where it will land.</li>
				<li>Tap a domino on the board to turn it where it lies. Drag it off the board to put it back.</li>
				<li>Tap a domino in the tray to turn it. It stays held (outlined in red), so you can also tap a square to put it there. <span class="kbd">R</span> turns the held domino.</li>
				<li>Each domino covers two squares, and every square gets covered.</li>
				<li><strong>Give up</strong> shows the finished board. The day counts as played but not solved.</li>
			</ul>

			<h3>Region rules</h3>
			<ul class="rules">
				<li><strong>A number</strong>: the spots in the region add up to exactly that.</li>
				<li><strong>&lt; or &gt; a number</strong>: the spots add up to less, or more, than that.</li>
				<li><strong>=</strong>: every square in the region shows the same number of spots.</li>
				<li><strong>≠</strong>: no two squares in the region match.</li>
				<li>Dotted squares have no rule.</li>
			</ul>
			<p class="note">A rule gets a tick when its region is full and it holds, and turns <span class="red">red</span> when it’s full and broken.</p>
		{/if}

		<p class="note">A new puzzle arrives every day at midnight, your time.</p>
		<button class="btn primary done" onclick={onclose}>Got it</button>
	</div>
</div>

<style>
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}
	h2 {
		margin: 0;
	}
	.close {
		border-radius: var(--r-round);
		width: 2.6rem;
		height: 2.6rem;
		display: grid;
		place-items: center;
		padding: 0;
		color: var(--text);
	}
	.close svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
	}
	h3 {
		font-size: 1rem;
		margin: 1.4rem 0 0.6rem;
		padding-top: 1rem;
		border-top: 1.5px solid var(--line);
	}
	.lead {
		font-size: 1.05rem;
		margin: 0.75rem 0 0.5rem;
	}
	.rules {
		margin: 0;
		padding-left: 1.1rem;
		display: grid;
		gap: 0.4rem;
		line-height: 1.45;
	}
	.note {
		color: var(--muted);
		line-height: 1.45;
		margin: 1rem 0 0;
	}
	.red {
		color: var(--accent-text);
	}
	.kbd {
		border-radius: var(--r-s);
		font-family: var(--font-mono);
		font-size: 0.8em;
		font-weight: 600;
		text-transform: var(--caps);
		border: 1.5px solid var(--line);
		padding: 0.05rem 0.35rem;
	}
	.example {
		display: flex;
		gap: 0.4rem;
		margin-bottom: 1rem;
	}
	.tile {
		border-radius: var(--r-m);
		width: 2.75rem;
		aspect-ratio: 1;
		display: grid;
		place-items: center;
		font-family: var(--font-display);
		font-size: 1.4rem;
		font-weight: 700;
		text-transform: uppercase;
		border: 2px solid var(--line);
		background: var(--surface);
	}
	.tile.small {
		border-radius: var(--r-s);
		width: 2.25rem;
		font-size: 1.1rem;
	}
	.tile.hit {
		background: var(--hit);
		border-color: var(--hit);
		color: var(--hit-text);
	}
	.tile.near {
		background: var(--near);
		border-color: var(--near);
		color: var(--near-text);
	}
	.tile.miss {
		background: var(--miss);
		border-color: var(--miss);
		color: var(--miss-text);
	}
	.legend {
		margin: 0;
		display: grid;
		gap: 0.7rem;
	}
	.legend div {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.legend dd {
		margin: 0;
		line-height: 1.4;
	}
	.ranks {
		margin: 0.6rem 0 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.ranks li {
		border-radius: var(--r-pill);
		font-family: var(--font-mono);
		font-size: 0.75rem;
		text-transform: var(--caps);
		border: 1.5px solid var(--line);
		padding: 0.2rem 0.5rem;
	}
	.ranks li:first-child {
		background: var(--solid);
		color: var(--solid-text);
	}
	.done {
		width: 100%;
		margin-top: 1.25rem;
	}
</style>

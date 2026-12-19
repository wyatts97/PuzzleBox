<script lang="ts">
	import { tick } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { adminPost, gameName, messageOf, shortDay } from '#lib/admin.ts';
	import Icon from '#lib/components/Icon.svelte';
	import PuzzlePreview from '#lib/components/PuzzlePreview.svelte';
	import { longDate } from '#lib/day.ts';
	import { sheet } from '#lib/sheet.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/** Which puzzle's answer is on show, so moving to another day or swapping hides it again. */
	let shown = $state('');
	const id = $derived(`${data.game.id}:${data.date}:${data.puzzle?.swaps}`);
	const answer = $derived(shown === id);

	let busy = $state(false);
	let asking = $state(false);
	let error = $state('');
	let done = $state('');

	// Another puzzle's message doesn't belong here.
	$effect(() => {
		void `${data.game.id}:${data.date}`;
		error = done = '';
	});

	async function send(action: 'make' | 'swap', live = false) {
		if (busy) return;
		asking = false;
		busy = true;
		error = done = '';
		try {
			await adminPost('puzzle', { action, game: data.game.id, date: data.date, live });
			await invalidateAll();
			await tick();
			done = action === 'make' ? 'Made. This is the puzzle.' : 'Swapped. This is the new puzzle.';
		} catch (err) {
			error = messageOf(err);
		}
		busy = false;
	}

	const others = $derived(data.puzzle?.replaced ?? 0);
</script>

<nav class="days" aria-label="Days">
	{#if data.previous}<a href="/admin/puzzles/{data.game.id}/{data.previous}"><Icon name="chevron-left" size={18} />{shortDay(data.previous)}</a>{/if}
	{#if data.next}<a class="next" href="/admin/puzzles/{data.game.id}/{data.next}">{shortDay(data.next)}<Icon name="chevron-right" size={18} /></a>{/if}
</nav>

<h1>{gameName(data.game)}</h1>
<p class="sub">{longDate(data.date)} <span class="mono">#{data.number}</span></p>

<div class="cols">
	<section aria-label="Preview">
		{#if data.puzzle}
			<PuzzlePreview game={data.game.id} pub={data.puzzle.public} solution={data.puzzle.solution} {answer} />
			<button class="btn" aria-pressed={answer} onclick={() => (shown = answer ? '' : id)}>{answer ? 'Hide the answer' : 'Show the answer'}</button>
		{:else}
			<p class="empty box">This puzzle hasn’t been made yet.</p>
		{/if}
	</section>

	<section class="side">
		<dl>
			<div><dt>Status</dt><dd>{#if data.state === 'locked'}<Icon name="lock" size={16} />{/if}{data.status}</dd></div>
			<div><dt>Played by</dt><dd>{data.results.plays}</dd></div>
			{#if data.puzzle}
				<div><dt>Made</dt><dd>{data.puzzle.created_at.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</dd></div>
				{#if data.puzzle.swaps}<div><dt>Swapped</dt><dd>{data.puzzle.swaps === 1 ? 'Once' : `${data.puzzle.swaps} times`}</dd></div>{/if}
			{/if}
		</dl>

		{#if !data.puzzle}
			<button class="btn primary" aria-disabled={busy} onclick={() => send('make')}>{busy ? 'Making it…' : 'Make it now'}</button>
			<p class="fine">Puzzles are made on their own as their day gets closer, so you only need this to see one early.</p>
		{:else if data.state === 'free'}
			<button class="btn primary" aria-disabled={busy} onclick={() => send('swap')}>{busy ? 'Making a new one…' : 'Swap for a new one'}</button>
			<p class="fine">Nobody has seen this puzzle, so you can swap it as often as you like. You can’t get an old one back. Hard ones can take a few seconds.</p>
		{:else if data.state === 'live'}
			<button class="btn" aria-disabled={busy} onclick={() => !busy && (asking = true)}>{busy ? 'Making a new one…' : 'Swap it anyway…'}</button>
			<p class="fine">This puzzle may already be on people’s phones, so only swap it if something’s wrong with it.</p>
		{:else}
			<p class="fine">This day is over, so its puzzle can’t change.</p>
		{/if}
		{#if others}<p class="fine">It was swapped after it came out. Results from the earlier {others === 1 ? 'puzzle' : 'puzzles'} still count.</p>{/if}
		<p class="done" role="status">{done}</p>
		<p class="error" role="alert">{error}</p>
	</section>
</div>

{#if asking}
	<div class="sheet-backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && (asking = false)}>
		<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="ask-title" tabindex="-1" use:sheet={() => (asking = false)}>
			<h2 id="ask-title">Swap a puzzle that’s out?</h2>
			<ul>
				<li>Anyone who already finished it keeps their result{data.results.plays ? ` (${data.results.plays} so far)` : ''}.</li>
				<li>Anyone partway through starts again the next time they open it.</li>
				<li>Phones that saved the old one may show it once more. Results from it still count.</li>
				<li>You can’t get the old one back.</li>
			</ul>
			<div class="actions">
				<button class="btn accent" onclick={() => send('swap', true)}>Swap it</button>
				<button class="btn" onclick={() => (asking = false)}>Keep it</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.days {
		display: flex;
		justify-content: space-between;
		margin: -0.5rem 0 0.5rem;
	}
	.days a {
		min-height: 2.75rem;
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		color: var(--muted);
		font-size: 0.9rem;
		text-decoration: none;
	}
	.days a:hover {
		color: var(--text);
	}
	.days .next {
		margin-left: auto;
	}
	h1 {
		margin: 0;
	}
	.sub {
		margin: 0.2rem 0 1.25rem;
		color: var(--muted);
	}
	.cols {
		display: grid;
		gap: 1.75rem;
	}
	section {
		display: grid;
		align-content: start;
		justify-items: start;
		gap: 1rem;
		min-width: 0;
	}
	.empty {
		margin: 0;
		padding: 2rem 1.25rem;
		width: 100%;
		text-align: center;
		color: var(--muted);
	}
	dl {
		width: 100%;
		margin: 0;
	}
	dl div {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.6rem 0;
		border-bottom: 1px solid var(--border);
	}
	dt {
		color: var(--muted);
	}
	dd {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		margin: 0;
		font-weight: 600;
	}
	.fine,
	.done,
	.error {
		margin: 0;
		font-size: 0.85rem;
		line-height: 1.5;
	}
	.fine {
		color: var(--muted);
	}
	.done {
		font-weight: 600;
	}
	.error {
		color: var(--accent-text);
	}
	.done:empty,
	.error:empty {
		display: none;
	}
	.sheet h2 {
		margin: 0 0 0.75rem;
	}
	.sheet ul {
		margin: 0;
		padding-left: 1.2rem;
		line-height: 1.5;
	}
	.sheet li + li {
		margin-top: 0.4rem;
	}
	.actions {
		display: flex;
		gap: 0.75rem;
		margin-top: 1.25rem;
	}
	@media (min-width: 900px) {
		.cols {
			grid-template-columns: minmax(0, 1fr) 18rem;
			gap: 3rem;
		}
	}
</style>

<script lang="ts">
	import type { Mark } from '@puzzlebox/engine';
	import Icon from './Icon.svelte';

	let { marks = {}, onkey }: { marks?: Record<string, Mark>; onkey: (key: string) => void } = $props();

	/** The marks in words, for screen readers. */
	const SAID: Record<Mark, string> = { hit: 'right spot', near: 'wrong spot', miss: 'not in the word' };
	const rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map((r) => r.split(''));
</script>

<div class="kb" role="group" aria-label="Keyboard">
	{#each rows as row, ri (ri)}
		<div class="row">
			{#if ri === 2}<button class="key wide" onclick={() => onkey('enter')}>Enter</button>{/if}
			{#each row as k (k)}
				<button class="key {marks[k] ?? ''}" aria-label={marks[k] && `${k.toUpperCase()}, ${SAID[marks[k]]}`} onclick={() => onkey(k)}>{k}</button>
			{/each}
			{#if ri === 2}<button class="key wide" aria-label="Delete" onclick={() => onkey('back')}><Icon name="backspace" size={22} /></button>{/if}
		</div>
	{/each}
</div>

<style>
	.kb {
		display: grid;
		gap: 0.45rem;
		user-select: none;
	}
	.row {
		display: flex;
		gap: 0.3rem;
		justify-content: center;
	}
	.key {
		border-radius: var(--r-s);
		flex: 1;
		max-width: 2.7rem;
		height: 3.4rem;
		padding: 0;
		border: 1.5px solid var(--outline);
		background: var(--surface);
		box-shadow: var(--sh-2);
		font-family: var(--font-mono);
		font-weight: 600;
		text-transform: uppercase;
		font-size: 0.9rem;
	}
	.key:active {
		transform: var(--press);
		box-shadow: none;
	}
	.wide {
		max-width: 4.3rem;
		flex: 1.6;
		font-size: 0.7rem;
	}
	.hit {
		background: var(--hit);
		color: var(--hit-text);
	}
	.near {
		background: var(--near);
		border-color: var(--near-edge);
		border-style: var(--near-line);
		color: var(--near-text);
	}
	.miss {
		background: var(--miss);
		border-color: var(--miss);
		color: var(--miss-text);
		box-shadow: none;
	}
</style>

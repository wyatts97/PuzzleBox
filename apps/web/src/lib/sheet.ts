/** Sheets on screen, newest last. Only the newest takes keys. */
const stack: HTMLElement[] = [];

/** Whether a sheet covers the game, which stops its clock. */
export const sheetOpen = (): boolean => stack.length > 0;

/**
 * Makes an element a proper dialog for as long as it's on the page: `<div class="sheet" tabindex="-1" use:sheet={close}>`.
 * It takes focus (or its [data-autofocus] child does), keeps Tab inside, closes on Escape, and gives focus back after.
 */
export function sheet(node: HTMLElement, close: () => void) {
	const opener = document.activeElement as HTMLElement | null;
	stack.push(node);
	(node.querySelector<HTMLElement>('[data-autofocus]') ?? node).focus({ preventScroll: true });

	// Capture keys before the game's own keyboard handler sees them, so typing doesn't play behind the sheet.
	const onKey = (e: KeyboardEvent) => {
		if (stack[stack.length - 1] !== node) return;
		e.stopPropagation();
		if (e.key === 'Escape') close();
		else if (e.key === 'Tab') keepInside(e);
	};
	function keepInside(e: KeyboardEvent) {
		const stops = node.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled)');
		if (!stops.length) return e.preventDefault();
		const first = stops[0];
		const last = stops[stops.length - 1];
		const at = document.activeElement;
		const leaving = e.shiftKey ? at === first || at === node : at === last;
		if (!leaving && node.contains(at)) return;
		e.preventDefault();
		(e.shiftKey ? last : first).focus();
	}
	window.addEventListener('keydown', onKey, { capture: true });
	return {
		destroy() {
			window.removeEventListener('keydown', onKey, { capture: true });
			stack.splice(stack.indexOf(node), 1);
			opener?.focus({ preventScroll: true });
		}
	};
}

/**
 * For word games played on a real keyboard, where Enter means "submit the word". A button that still has
 * focus from a click would be pressed by that same Enter, so clicks and typing let go of it.
 * Someone who reached a button with Tab keeps it, and their Enter presses the button.
 */
const BUTTONS = 'button, a[href]';

/** Enter belongs to the focused button rather than the game. */
export const pressesButton = (e: KeyboardEvent): boolean => e.target instanceof Element && e.target.closest(BUTTONS) !== null;

/** Call when a letter is typed. */
export function releaseFocus(): void {
	const at = document.activeElement;
	if (at instanceof HTMLElement && at.matches(BUTTONS)) at.blur();
}

/** A window click handler. Clicks made with the keyboard have no `detail` and keep focus. */
export function releaseClicked(e: MouseEvent): void {
	const button = e.detail > 0 && e.target instanceof Element ? e.target.closest<HTMLElement>(BUTTONS) : null;
	if (button && button === document.activeElement) button.blur();
}

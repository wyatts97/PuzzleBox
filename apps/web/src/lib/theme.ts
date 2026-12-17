/**
 * Light/dark preference. "system" follows the device; the others pin it.
 * app.html applies the saved choice before first paint so there's no flash.
 */
export type ThemePref = 'system' | 'light' | 'dark';

const KEY = 'pb:theme';
const PAPER = '#f3efe4';
const INK = '#14130f';

export function getThemePref(): ThemePref {
	try {
		const v = localStorage.getItem(KEY);
		return v === 'light' || v === 'dark' ? v : 'system';
	} catch {
		return 'system';
	}
}

export function systemIsDark(): boolean {
	return matchMedia('(prefers-color-scheme: dark)').matches;
}

/** The theme actually showing right now. */
export function effectiveTheme(pref = getThemePref()): 'light' | 'dark' {
	return pref === 'system' ? (systemIsDark() ? 'dark' : 'light') : pref;
}

export function setThemePref(pref: ThemePref): void {
	try {
		if (pref === 'system') localStorage.removeItem(KEY);
		else localStorage.setItem(KEY, pref);
	} catch {
		// storage disabled: the choice lasts for this page only
	}
	const root = document.documentElement;
	if (pref === 'system') delete root.dataset.theme;
	else root.dataset.theme = pref;
	syncThemeColor(pref);
}

/** Point the browser/status-bar colour at the theme in use. */
export function syncThemeColor(pref = getThemePref()): void {
	for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
		const forDark = meta.media.includes('dark');
		meta.content = pref === 'system' ? (forDark ? INK : PAPER) : pref === 'dark' ? INK : PAPER;
	}
}

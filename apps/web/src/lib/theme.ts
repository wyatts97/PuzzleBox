/**
 * Three separate choices. The style is the look ("ink" or "cozy"); light or dark, and high contrast, apply to either.
 * All are attributes on <html> that app.css reads. app.html sets them before first paint so
 * there's no flash, and keeps its own copy of the status-bar colours: change them in both places.
 */
export type StylePref = 'ink' | 'cozy';
/** "system" follows the device; the others pin it. */
export type ThemePref = 'system' | 'light' | 'dark';

const KEY = 'pb:theme';
const STYLE_KEY = 'pb:style';
const CONTRAST_KEY = 'pb:contrast';

/** Each style's page background, for the browser's status bar. */
const GROUND: Record<StylePref, { light: string; dark: string }> = {
	ink: { light: '#f3efe4', dark: '#14130f' },
	cozy: { light: '#f4f1ea', dark: '#211f1b' }
};

function read(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

function write(key: string, value: string | null): void {
	try {
		if (value === null) localStorage.removeItem(key);
		else localStorage.setItem(key, value);
	} catch {
		// storage disabled: the choice lasts for this page only
	}
}

export const getStyle = (): StylePref => (read(STYLE_KEY) === 'cozy' ? 'cozy' : 'ink');

export function setStyle(style: StylePref): void {
	write(STYLE_KEY, style === 'ink' ? null : style);
	const root = document.documentElement;
	if (style === 'ink') delete root.dataset.style;
	else root.dataset.style = style;
	syncThemeColor(getThemePref(), style);
}

export type ContrastPref = 'standard' | 'high';

export const getContrast = (): ContrastPref => (read(CONTRAST_KEY) === 'high' ? 'high' : 'standard');

export function setContrast(contrast: ContrastPref): void {
	write(CONTRAST_KEY, contrast === 'high' ? 'high' : null);
	const root = document.documentElement;
	if (contrast === 'high') root.dataset.contrast = 'high';
	else delete root.dataset.contrast;
}

export function getThemePref(): ThemePref {
	const v = read(KEY);
	return v === 'light' || v === 'dark' ? v : 'system';
}

export function systemIsDark(): boolean {
	return matchMedia('(prefers-color-scheme: dark)').matches;
}

/** Whether light or dark is showing right now. */
export function effectiveTheme(pref = getThemePref()): 'light' | 'dark' {
	return pref === 'system' ? (systemIsDark() ? 'dark' : 'light') : pref;
}

export function setThemePref(pref: ThemePref): void {
	write(KEY, pref === 'system' ? null : pref);
	const root = document.documentElement;
	if (pref === 'system') delete root.dataset.theme;
	else root.dataset.theme = pref;
	syncThemeColor(pref);
}

/** Point the browser/status-bar colour at the theme in use. */
export function syncThemeColor(pref = getThemePref(), style = getStyle()): void {
	for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
		meta.content = GROUND[style][pref === 'system' ? (meta.media.includes('dark') ? 'dark' : 'light') : pref];
	}
}

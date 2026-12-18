/**
 * The home screen icon. Phones copy it when the app is installed: iPhones from the
 * apple-touch-icon link, Android from the manifest. So picking one points those links at that
 * version. app.html does the same before first paint, from the same data-light / data-dark pairs.
 */
export type IconPref = 'light' | 'dark';

const KEY = 'pb:icon';

export function getIcon(): IconPref {
	try {
		return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light';
	} catch {
		return 'light';
	}
}

export function setIcon(icon: IconPref): void {
	try {
		if (icon === 'light') localStorage.removeItem(KEY);
		else localStorage.setItem(KEY, icon);
	} catch {
		// storage disabled: the choice lasts for this page only
	}
	for (const link of document.querySelectorAll<HTMLLinkElement>('link[data-dark]')) link.setAttribute('href', link.dataset[icon]!);
}

/** Native share sheet on phones, clipboard elsewhere. Returns a short status message. */
export async function shareText(text: string): Promise<string> {
	if (typeof navigator.share === 'function') {
		try {
			await navigator.share({ text });
			return '';
		} catch (err) {
			if ((err as DOMException)?.name === 'AbortError') return '';
		}
	}
	try {
		await navigator.clipboard.writeText(text);
		return 'Copied to clipboard';
	} catch {
		return 'Could not copy';
	}
}

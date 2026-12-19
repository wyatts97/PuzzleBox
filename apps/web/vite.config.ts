import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { build, defineConfig, type Plugin } from 'vite';

/**
 * `import code from './file.ts?thread'` gives that file and everything it uses as one script, for
 * `new Worker(code, { eval: true })`. Vite can only bundle workers for browsers, and Node can't run the
 * engine's TypeScript as it is. The same script works in `npm run dev` and in the built server.
 */
function thread(): Plugin {
	const PREFIX = '\0thread:';
	return {
		name: 'puzzlebox-thread',
		enforce: 'pre',
		async resolveId(id, importer) {
			if (!id.endsWith('?thread')) return;
			const file = await this.resolve(id.slice(0, -'?thread'.length), importer);
			return file && PREFIX + file.id;
		},
		async load(id) {
			if (!id.startsWith(PREFIX)) return;
			const made = await build({
				configFile: false,
				logLevel: 'warn',
				ssr: { noExternal: true },
				build: {
					ssr: id.slice(PREFIX.length),
					write: false,
					// Worker scripts given as text are CommonJS.
					rolldownOptions: { output: { format: 'cjs', codeSplitting: false } }
				}
			});
			if (!('output' in made)) throw new Error('Expected one bundle');
			const [script] = made.output;
			if (this.meta.watchMode) for (const file of Object.keys(script.modules)) this.addWatchFile(file);
			return `export default ${JSON.stringify(script.code)}`;
		}
	};
}

/** Drops the older .woff copy @fontsource lists beside each .woff2, which every supported browser reads. */
function woff2Only(): Plugin {
	return {
		name: 'puzzlebox-woff2-only',
		enforce: 'pre',
		transform: {
			filter: { id: /@fontsource.*\.css$/ },
			handler: (css) => ({ code: css.replace(/,\s*url\([^)]*\.woff\)\s*format\('woff'\)/g, ''), map: null })
		}
	};
}

export default defineConfig({
	// SvelteKit 3 takes its config here (svelte.config.js is no longer read).
	plugins: [thread(), woff2Only(), sveltekit({ adapter: adapter() })],
	// The engine package ships TypeScript source, so Vite must compile it rather than externalise it.
	ssr: { noExternal: ['@puzzlebox/engine'] },
	server: { fs: { allow: ['../../packages'] } }
});

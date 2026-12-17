import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	// SvelteKit 3 takes its config here (svelte.config.js is no longer read).
	plugins: [sveltekit({ adapter: adapter() })],
	// The engine package ships TypeScript source, so Vite must compile it rather than externalise it.
	ssr: { noExternal: ['@puzzlebox/engine'] },
	server: { fs: { allow: ['../../packages'] } }
});

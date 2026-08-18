import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
export default {
	preprocess: vitePreprocess(),
	kit: {
		adapter: adapter(),
		// Absolute asset URLs, because the service worker serves the cached /offline document in
		// place of whatever path failed. Relative "./_app/..." links would resolve against that
		// path (/feed/_app/...) and the page would come up unstyled.
		paths: { relative: false },
		// Not "CSRF off": SvelteKit compares Origin against event.url.origin, which adapter-node
		// has to guess when ORIGIN is unset (it assumes https, breaking every plain-http form
		// post). src/hooks.server.ts enforces the same rule against the real Host header instead,
		// which needs no configuration and also covers the JSON endpoints.
		csrf: { trustedOrigins: ['*'] }
	}
};

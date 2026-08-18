/// <reference types="@sveltejs/kit" />
/// <reference lib="webworker" />

import { build, files, version } from '$service-worker';
import { strategyFor } from '$lib/sw-strategy';

// SvelteKit registers this file automatically; there is no registration code in the app.
const sw = self as unknown as ServiceWorkerGlobalScope;

const CACHE = `open-yt-${version}`;
const OFFLINE_PAGE = '/offline';

/** Build output plus everything in static/ — all immutable for this version. */
const ASSETS = [...build, ...files];
const PRECACHED = new Set([...ASSETS, OFFLINE_PAGE]);

sw.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(CACHE);
			await cache.addAll(ASSETS);

			// Fetched without credentials on purpose: the signed-in render of /offline would bake
			// this user's masthead, subscriptions and admin links into a cache every account on
			// the device shares. Anonymous, it renders as a standalone page.
			const offline = await fetch(OFFLINE_PAGE, { credentials: 'omit', cache: 'reload' });
			if (offline.ok) await cache.put(OFFLINE_PAGE, offline);

			await sw.skipWaiting();
		})()
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			for (const key of await caches.keys()) {
				if (key !== CACHE) await caches.delete(key);
			}
			await sw.clients.claim();
		})()
	);
});

sw.addEventListener('fetch', (event) => {
	const strategy = strategyFor({
		method: event.request.method,
		url: event.request.url,
		origin: sw.location.origin,
		isNavigation: event.request.mode === 'navigate',
		precached: PRECACHED
	});

	if (strategy === 'skip' || strategy === 'network-only') return;

	if (strategy === 'cache-first') {
		event.respondWith(
			(async () => {
				const cache = await caches.open(CACHE);
				const hit = await cache.match(new URL(event.request.url).pathname);
				return hit ?? fetch(event.request);
			})()
		);
		return;
	}

	// navigate: the network owns the response, the cache only covers being offline.
	event.respondWith(
		(async () => {
			try {
				return await fetch(event.request);
			} catch {
				const cache = await caches.open(CACHE);
				return (
					(await cache.match(OFFLINE_PAGE)) ??
					new Response('Offline', { status: 503, headers: { 'content-type': 'text/plain' } })
				);
			}
		})()
	);
});

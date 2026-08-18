export type Strategy =
	/** Precached build output and static assets — immutable, so serve from cache first. */
	| 'cache-first'
	/** Everything else: always hit the network, never store the response. */
	| 'network-only'
	/** A page load: network first, falling back to the cached offline page. */
	| 'navigate'
	/** Not the service worker's business at all (media streams, non-GET, cross-origin). */
	| 'skip';

export type StrategyInput = {
	method: string;
	url: string;
	origin: string;
	isNavigation: boolean;
	precached: ReadonlySet<string>;
};

/**
 * Deliberately conservative: only assets that shipped with this build are cached. Pages and API
 * responses carry per-user data (watch history, admin state) and a shared cache would leak them
 * between accounts on the same device, so they are never stored.
 */
export function strategyFor({
	method,
	url,
	origin,
	isNavigation,
	precached
}: StrategyInput): Strategy {
	if (method !== 'GET') return 'skip';

	let parsed: URL;
	try {
		parsed = new URL(url);
	} catch {
		return 'skip';
	}

	// Cross-origin (only the SponsorBlock API, which must stay live) is left alone.
	if (parsed.origin !== origin) return 'skip';

	// Video and subtitle bodies are far too large for Cache Storage, and range requests
	// interact badly with it.
	if (/^\/api\/videos\/\d+\/(stream|subtitles)$/.test(parsed.pathname)) return 'skip';

	if (precached.has(parsed.pathname)) return 'cache-first';
	if (isNavigation) return 'navigate';

	return 'network-only';
}

import { describe, expect, it } from 'vitest';
import { strategyFor, type StrategyInput } from './sw-strategy';

const ORIGIN = 'https://yt.example.com';
const PRECACHED = new Set(['/_app/immutable/entry/app.js', '/icons/icon-192.png', '/offline']);

function decide(overrides: Partial<StrategyInput> & { url: string }) {
	return strategyFor({
		method: 'GET',
		origin: ORIGIN,
		isNavigation: false,
		precached: PRECACHED,
		...overrides
	});
}

describe('strategyFor', () => {
	it('serves precached build output from the cache', () => {
		expect(decide({ url: `${ORIGIN}/_app/immutable/entry/app.js` })).toBe('cache-first');
		expect(decide({ url: `${ORIGIN}/icons/icon-192.png` })).toBe('cache-first');
	});

	it('treats page loads as navigations so they can fall back offline', () => {
		expect(decide({ url: `${ORIGIN}/watch?v=abc`, isNavigation: true })).toBe('navigate');
	});

	/** The important one: per-user data must never land in a shared cache. */
	it('never caches api responses', () => {
		for (const path of ['/api/health', '/api/playlists', '/api/jobs', '/api/suggest?q=a']) {
			expect(decide({ url: ORIGIN + path })).toBe('network-only');
		}
	});

	it('never caches page data requests', () => {
		expect(decide({ url: `${ORIGIN}/feed/history/__data.json` })).toBe('network-only');
	});

	it('skips media streams and subtitles entirely', () => {
		expect(decide({ url: `${ORIGIN}/api/videos/12/stream` })).toBe('skip');
		expect(decide({ url: `${ORIGIN}/api/videos/12/subtitles` })).toBe('skip');
	});

	it('still handles thumbnails over the network', () => {
		expect(decide({ url: `${ORIGIN}/api/videos/12/thumb` })).toBe('network-only');
	});

	it('skips every non-GET method', () => {
		for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']) {
			expect(decide({ url: `${ORIGIN}/api/progress`, method })).toBe('skip');
		}
	});

	it('skips cross-origin requests', () => {
		expect(decide({ url: 'https://sponsor.ajay.app/api/skipSegments?videoID=x' })).toBe('skip');
		expect(decide({ url: 'https://i.ytimg.com/vi/x/hqdefault.jpg' })).toBe('skip');
	});

	it('skips an unparseable url instead of throwing', () => {
		expect(decide({ url: 'not-a-url' })).toBe('skip');
	});

	it('ignores the query string when matching precached assets', () => {
		expect(decide({ url: `${ORIGIN}/icons/icon-192.png?v=2` })).toBe('cache-first');
	});
});

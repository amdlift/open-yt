import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { MEDIA_DIR } from './paths';
import { toRelative } from './media';

const MAX_BYTES = 8 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 20_000;

/**
 * Only YouTube's own image hosts are ever fetched or proxied, so a poisoned url in
 * extractor output cannot turn this into an open proxy against the local network.
 */
const ALLOWED_HOSTS = new Set([
	'yt3.ggpht.com',
	'yt3.googleusercontent.com',
	'yt4.ggpht.com',
	'i.ytimg.com',
	'i9.ytimg.com',
	'img.youtube.com',
	'lh3.googleusercontent.com'
]);

export function isAllowedImageUrl(raw: string) {
	try {
		const url = new URL(raw);
		return url.protocol === 'https:' && ALLOWED_HOSTS.has(url.hostname);
	} catch {
		return false;
	}
}

export async function fetchImage(raw: string) {
	if (!isAllowedImageUrl(raw)) throw new Error('That image host is not allowed.');

	const res = await fetch(raw, {
		headers: { 'user-agent': 'open-yt' },
		signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
	});
	if (!res.ok) throw new Error(`Image request failed with ${res.status}`);

	const contentType = res.headers.get('content-type') ?? '';
	if (!contentType.startsWith('image/')) throw new Error(`Unexpected content type ${contentType}`);

	const buffer = Buffer.from(await res.arrayBuffer());
	if (buffer.byteLength > MAX_BYTES) throw new Error('Image is too large.');

	return { buffer, contentType };
}

/**
 * Copies a channel avatar or banner into the media volume so the UI never has to load
 * anything from Google at render time. Returns a MEDIA_DIR-relative path.
 */
export async function cacheSourceImage(
	remoteUrl: string | null,
	slug: string,
	kind: 'avatar' | 'banner'
): Promise<string | null> {
	if (!remoteUrl) return null;

	try {
		const { buffer, contentType } = await fetchImage(remoteUrl);
		const extension = contentType.includes('png')
			? 'png'
			: contentType.includes('webp')
				? 'webp'
				: 'jpg';

		const absolute = join(MEDIA_DIR, '_sources', slug, `${kind}.${extension}`);
		await mkdir(dirname(absolute), { recursive: true });
		await writeFile(absolute, buffer);
		return toRelative(absolute);
	} catch {
		// A missing avatar is cosmetic; the UI falls back to a letter tile.
		return null;
	}
}

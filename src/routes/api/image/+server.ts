import { error } from '@sveltejs/kit';
import { requireApiUser } from '$lib/server/auth';
import { fetchImage, isAllowedImageUrl } from '$lib/server/images';
import type { RequestHandler } from './$types';

/**
 * Proxies thumbnails for things that are not in the library yet (live YouTube search results,
 * videos still queued for download) so the browser never talks to Google directly.
 */
export const GET: RequestHandler = async ({ locals, url }) => {
	requireApiUser(locals);

	const target = url.searchParams.get('u');
	if (!target) throw error(400, 'u is required');
	if (!isAllowedImageUrl(target)) throw error(400, 'That image host is not allowed.');

	try {
		const { buffer, contentType } = await fetchImage(target);
		return new Response(buffer, {
			headers: {
				'content-type': contentType,
				'cache-control': 'private, max-age=86400'
			}
		});
	} catch (err) {
		throw error(502, err instanceof Error ? err.message : 'Could not fetch that image.');
	}
};

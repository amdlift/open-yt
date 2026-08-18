import { error, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { requireApiUser } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { videos } from '$lib/server/db/schema';
import { serveFile, toAbsolute } from '$lib/server/media';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, params, request }) => {
	requireApiUser(locals);

	const id = Number(params.id);
	if (!Number.isInteger(id)) throw error(400, 'Bad video id');

	const video = db
		.select({ ytId: videos.ytId, thumbPath: videos.thumbPath })
		.from(videos)
		.where(eq(videos.id, id))
		.get();

	if (!video) throw error(404, 'Unknown video');

	// A video that has not downloaded yet has no local still, so fall back to YouTube's —
	// through our proxy, so the browser still never talks to Google directly.
	const remote = `/api/image?u=${encodeURIComponent(`https://i.ytimg.com/vi/${video.ytId}/hqdefault.jpg`)}`;
	if (!video.thumbPath) throw redirect(302, remote);

	try {
		return await serveFile(toAbsolute(video.thumbPath), request);
	} catch {
		throw redirect(302, remote);
	}
};

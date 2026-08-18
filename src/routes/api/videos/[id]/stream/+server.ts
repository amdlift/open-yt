import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { requireApiUser } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { videos } from '$lib/server/db/schema';
import { serveFile, toAbsolute } from '$lib/server/media';
import type { RequestHandler } from './$types';

const handler: RequestHandler = async ({ locals, params, request }) => {
	requireApiUser(locals);

	const id = Number(params.id);
	if (!Number.isInteger(id)) throw error(400, 'Bad video id');

	const video = db
		.select({ mediaPath: videos.mediaPath, status: videos.status })
		.from(videos)
		.where(eq(videos.id, id))
		.get();

	if (!video) throw error(404, 'Unknown video');
	if (!video.mediaPath) throw error(409, `Video is ${video.status}, not on disk`);

	try {
		return await serveFile(toAbsolute(video.mediaPath), request);
	} catch {
		throw error(404, 'Media file is missing from disk');
	}
};

export const GET = handler;
export const HEAD = handler;

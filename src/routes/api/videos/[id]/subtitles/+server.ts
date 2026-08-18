import { error } from '@sveltejs/kit';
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
		.select({ subtitlePath: videos.subtitlePath })
		.from(videos)
		.where(eq(videos.id, id))
		.get();

	if (!video?.subtitlePath) throw error(404, 'No subtitles for this video');

	try {
		return await serveFile(toAbsolute(video.subtitlePath), request);
	} catch {
		throw error(404, 'Subtitle file is missing from disk');
	}
};

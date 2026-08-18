import { error, json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { requireApiUser } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { videos } from '$lib/server/db/schema';
import { enqueueVideoDownload } from '$lib/server/jobs';
import { wake } from '$lib/server/queue';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ locals, params }) => {
	requireApiUser(locals);

	const id = Number(params.id);
	if (!Number.isInteger(id)) throw error(400, 'Bad video id');

	const video = db
		.select({ id: videos.id, title: videos.title, status: videos.status })
		.from(videos)
		.where(eq(videos.id, id))
		.get();

	if (!video) throw error(404, 'Unknown video');
	if (video.status === 'unavailable') throw error(409, 'YouTube no longer has this video');
	if (video.status === 'downloaded') return json({ queued: false, reason: 'already downloaded' });

	const jobId = enqueueVideoDownload(video, 2);
	wake();

	return json({ queued: jobId !== null, jobId });
};

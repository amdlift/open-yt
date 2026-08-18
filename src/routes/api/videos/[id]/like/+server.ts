import { error, json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { requireApiUser } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { likes } from '$lib/server/db/schema';
import { likeStateFor } from '$lib/server/queries';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, params, request }) => {
	const user = requireApiUser(locals);

	const videoId = Number(params.id);
	if (!Number.isInteger(videoId)) throw error(400, 'Bad video id');

	const { value } = (await request.json()) as { value?: unknown };
	if (value !== 0 && value !== 1 && value !== -1) throw error(400, 'value must be -1, 0 or 1');

	if (value === 0) {
		db.delete(likes)
			.where(and(eq(likes.userId, user.id), eq(likes.videoId, videoId)))
			.run();
	} else {
		db.insert(likes)
			.values({ userId: user.id, videoId, value })
			.onConflictDoUpdate({ target: [likes.userId, likes.videoId], set: { value } })
			.run();
	}

	return json(likeStateFor(user.id, videoId));
};

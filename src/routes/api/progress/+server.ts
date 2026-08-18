import { error, json } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { requireApiUser } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { watchHistory } from '$lib/server/db/schema';
import type { RequestHandler } from './$types';

const COMPLETE_RATIO = 0.92;

export const POST: RequestHandler = async ({ locals, request }) => {
	const user = requireApiUser(locals);

	const body = (await request.json()) as {
		videoId?: unknown;
		positionS?: unknown;
		durationS?: unknown;
		ended?: unknown;
	};

	const videoId = Number(body.videoId);
	const positionS = Number(body.positionS);
	const durationS = Number(body.durationS);
	if (!Number.isInteger(videoId) || !Number.isFinite(positionS)) throw error(400, 'Bad payload');

	const completed =
		body.ended === true || (durationS > 0 && positionS / durationS >= COMPLETE_RATIO);

	db.insert(watchHistory)
		.values({
			userId: user.id,
			videoId,
			positionS: Math.max(0, positionS),
			completed,
			lastWatchedAt: Math.floor(Date.now() / 1000)
		})
		.onConflictDoUpdate({
			target: [watchHistory.userId, watchHistory.videoId],
			set: {
				positionS: Math.max(0, positionS),
				completed,
				lastWatchedAt: Math.floor(Date.now() / 1000),
				// Restarting a finished video counts as another view.
				watchCount: sql`${watchHistory.watchCount} + case when ${watchHistory.completed} = 1 and ${positionS} < 5 then 1 else 0 end`
			}
		})
		.run();

	return json({ ok: true, completed });
};

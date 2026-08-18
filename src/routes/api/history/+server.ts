import { json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { requireApiUser } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { watchHistory } from '$lib/server/db/schema';
import type { RequestHandler } from './$types';

export const DELETE: RequestHandler = async ({ locals, request }) => {
	const user = requireApiUser(locals);

	const body = (await request.json().catch(() => ({}))) as { videoId?: unknown; all?: unknown };

	if (body.all === true) {
		db.delete(watchHistory).where(eq(watchHistory.userId, user.id)).run();
		return json({ ok: true, cleared: 'all' });
	}

	const videoId = Number(body.videoId);
	if (!Number.isInteger(videoId)) return json({ ok: false }, { status: 400 });

	db.delete(watchHistory)
		.where(and(eq(watchHistory.userId, user.id), eq(watchHistory.videoId, videoId)))
		.run();

	return json({ ok: true });
};

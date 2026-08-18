import { error, json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { requireApiUser } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { videos } from '$lib/server/db/schema';
import { addToPlaylist, ownedPlaylist, removeFromPlaylist } from '$lib/server/playlists';
import type { RequestHandler } from './$types';

async function readVideoId(request: Request) {
	const body = (await request.json().catch(() => ({}))) as { videoId?: unknown };
	const videoId = Number(body.videoId);
	if (!Number.isInteger(videoId)) throw error(400, 'videoId is required');
	return videoId;
}

export const POST: RequestHandler = async ({ locals, params, request }) => {
	const user = requireApiUser(locals);
	const playlist = ownedPlaylist(user, params.id);
	const videoId = await readVideoId(request);

	const exists = db.select({ id: videos.id }).from(videos).where(eq(videos.id, videoId)).get();
	if (!exists) throw error(404, 'Unknown video');

	addToPlaylist(playlist.id, videoId);
	return json({ ok: true });
};

export const DELETE: RequestHandler = async ({ locals, params, request }) => {
	const user = requireApiUser(locals);
	const playlist = ownedPlaylist(user, params.id);
	const videoId = await readVideoId(request);

	removeFromPlaylist(playlist.id, videoId);
	return json({ ok: true });
};

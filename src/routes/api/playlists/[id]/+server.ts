import { error, json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { requireApiUser } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { userPlaylists } from '$lib/server/db/schema';
import { ownedPlaylist } from '$lib/server/playlists';
import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = async ({ locals, params, request }) => {
	const user = requireApiUser(locals);
	const playlist = ownedPlaylist(user, params.id);

	const body = (await request.json()) as { name?: unknown; visibility?: unknown };
	const patch: { name?: string; visibility?: 'private' | 'shared' } = {};

	if (typeof body.name === 'string') {
		const name = body.name.trim();
		if (!name || name.length > 100) throw error(400, 'Name must be 1–100 characters.');
		patch.name = name;
	}
	if (body.visibility === 'private' || body.visibility === 'shared') {
		patch.visibility = body.visibility;
	}
	if (Object.keys(patch).length === 0) throw error(400, 'Nothing to update');

	const updated = db
		.update(userPlaylists)
		.set(patch)
		.where(eq(userPlaylists.id, playlist.id))
		.returning()
		.get();

	return json(updated);
};

export const DELETE: RequestHandler = ({ locals, params }) => {
	const user = requireApiUser(locals);
	const playlist = ownedPlaylist(user, params.id);

	db.delete(userPlaylists).where(eq(userPlaylists.id, playlist.id)).run();
	return json({ ok: true });
};

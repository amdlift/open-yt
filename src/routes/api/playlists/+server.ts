import { error, json } from '@sveltejs/kit';
import { eq, inArray } from 'drizzle-orm';
import { requireApiUser } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { userPlaylistItems, userPlaylists } from '$lib/server/db/schema';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, url }) => {
	const user = requireApiUser(locals);

	const rows = db
		.select()
		.from(userPlaylists)
		.where(eq(userPlaylists.userId, user.id))
		.orderBy(userPlaylists.isWatchLater, userPlaylists.name)
		.all();

	if (url.searchParams.get('withItems') !== '1') return json(rows);

	const ids = rows.map((row) => row.id);
	const items =
		ids.length > 0
			? db
					.select({
						playlistId: userPlaylistItems.playlistId,
						videoId: userPlaylistItems.videoId
					})
					.from(userPlaylistItems)
					.where(inArray(userPlaylistItems.playlistId, ids))
					.all()
			: [];

	const byPlaylist = new Map<number, number[]>();
	for (const item of items) {
		const list = byPlaylist.get(item.playlistId) ?? [];
		list.push(item.videoId);
		byPlaylist.set(item.playlistId, list);
	}

	return json(rows.map((row) => ({ ...row, videoIds: byPlaylist.get(row.id) ?? [] })));
};

export const POST: RequestHandler = async ({ locals, request }) => {
	const user = requireApiUser(locals);

	const body = (await request.json()) as {
		name?: unknown;
		isWatchLater?: unknown;
		visibility?: unknown;
	};

	const name = typeof body.name === 'string' ? body.name.trim() : '';
	if (!name || name.length > 100) throw error(400, 'Give the playlist a name (1–100 characters).');

	const isWatchLater = body.isWatchLater === true;
	const visibility = body.visibility === 'shared' ? 'shared' : 'private';

	if (isWatchLater) {
		const existing = db
			.select()
			.from(userPlaylists)
			.where(eq(userPlaylists.userId, user.id))
			.all()
			.find((row) => row.isWatchLater);
		if (existing) return json(existing);
	}

	const created = db
		.insert(userPlaylists)
		.values({ userId: user.id, name, isWatchLater, visibility })
		.returning()
		.get();

	return json(created, { status: 201 });
};

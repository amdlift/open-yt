import { error } from '@sveltejs/kit';
import { and, eq, sql } from 'drizzle-orm';
import { db } from './db';
import { userPlaylistItems, userPlaylists } from './db/schema';
import type { SessionUser } from './auth';

export function ownedPlaylist(user: SessionUser, rawId: string) {
	const id = Number(rawId);
	if (!Number.isInteger(id)) throw error(400, 'Bad playlist id');

	const playlist = db
		.select()
		.from(userPlaylists)
		.where(and(eq(userPlaylists.id, id), eq(userPlaylists.userId, user.id)))
		.get();

	if (!playlist) throw error(404, 'Unknown playlist');
	return playlist;
}

export function readablePlaylist(user: SessionUser, rawId: string) {
	const id = Number(rawId);
	if (!Number.isInteger(id)) throw error(400, 'Bad playlist id');

	const playlist = db.select().from(userPlaylists).where(eq(userPlaylists.id, id)).get();
	if (!playlist) throw error(404, 'Unknown playlist');
	if (playlist.userId !== user.id && playlist.visibility !== 'shared') {
		throw error(403, 'That playlist is private');
	}
	return playlist;
}

export function addToPlaylist(playlistId: number, videoId: number) {
	const next = db
		.select({ max: sql<number | null>`max(${userPlaylistItems.position})` })
		.from(userPlaylistItems)
		.where(eq(userPlaylistItems.playlistId, playlistId))
		.get();

	db.insert(userPlaylistItems)
		.values({ playlistId, videoId, position: (next?.max ?? 0) + 1 })
		.onConflictDoNothing()
		.run();
}

export function removeFromPlaylist(playlistId: number, videoId: number) {
	db.delete(userPlaylistItems)
		.where(
			and(eq(userPlaylistItems.playlistId, playlistId), eq(userPlaylistItems.videoId, videoId))
		)
		.run();
}

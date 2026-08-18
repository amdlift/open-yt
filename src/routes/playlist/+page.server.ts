import { error, redirect } from '@sveltejs/kit';
import { requireUser } from '$lib/server/auth';
import { playlistVideos } from '$lib/server/queries';
import { readablePlaylist } from '$lib/server/playlists';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const user = requireUser(locals);

	const list = url.searchParams.get('list');
	if (!list) throw redirect(303, '/feed/playlists');

	const playlist = readablePlaylist(user, list);
	const videos = playlistVideos(user.id, playlist.id);
	if (!playlist) throw error(404, 'Unknown playlist');

	return {
		title: `${playlist.name} — open-yt`,
		playlist: {
			id: playlist.id,
			name: playlist.name,
			description: playlist.description,
			visibility: playlist.visibility,
			isWatchLater: playlist.isWatchLater,
			mine: playlist.userId === user.id
		},
		videos
	};
};

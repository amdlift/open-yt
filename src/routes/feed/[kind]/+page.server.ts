import { error } from '@sveltejs/kit';
import { requireUser } from '$lib/server/auth';
import {
	historyFeed,
	likedFeed,
	playlistVideos,
	playlistsForUser,
	subscriptionFeed,
	subscriptionsForUser,
	watchLaterPlaylist
} from '$lib/server/queries';
import type { VideoCardData } from '$lib/types';
import type { PageServerLoad } from './$types';

const KINDS = ['subscriptions', 'history', 'liked', 'playlists', 'watch-later', 'you'] as const;
type Kind = (typeof KINDS)[number];

const HEADINGS: Record<Kind, string> = {
	subscriptions: 'Subscriptions',
	history: 'Watch history',
	liked: 'Liked videos',
	playlists: 'Playlists',
	'watch-later': 'Watch later',
	you: 'You'
};

export const load: PageServerLoad = ({ locals, params }) => {
	const user = requireUser(locals);
	const kind = params.kind as Kind;
	if (!KINDS.includes(kind)) throw error(404, 'Unknown feed');

	let videos: VideoCardData[] = [];
	if (kind === 'subscriptions') videos = subscriptionFeed(user.id);
	else if (kind === 'history') videos = historyFeed(user.id);
	else if (kind === 'liked') videos = likedFeed(user.id);
	else if (kind === 'watch-later') {
		const list = watchLaterPlaylist(user.id);
		videos = list ? playlistVideos(user.id, list.id) : [];
	} else if (kind === 'you') {
		videos = historyFeed(user.id, 12);
	}

	return {
		title: `${HEADINGS[kind]} — open-yt`,
		kind,
		heading: HEADINGS[kind],
		videos,
		playlists: kind === 'playlists' || kind === 'you' ? playlistsForUser(user.id) : [],
		channels: kind === 'you' ? subscriptionsForUser(user.id) : [],
		liked: kind === 'you' ? likedFeed(user.id, 12) : []
	};
};

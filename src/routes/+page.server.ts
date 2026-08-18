import { db } from '$lib/server/db';
import { sources, videos } from '$lib/server/db/schema';
import { eq, sql } from 'drizzle-orm';
import { homeFeed, topAffinityChannel } from '$lib/server/recommend';
import { continueWatching, recentlyAdded, videosForChannel } from '$lib/server/queries';
import { requireUser } from '$lib/server/auth';
import type { Shelf } from '$lib/types';
import type { PageServerLoad } from './$types';

const CHIPS = ['All', 'Recently added', 'Unwatched', 'Longest', 'Shortest'] as const;

export const load: PageServerLoad = ({ locals, url }) => {
	const user = requireUser(locals);
	const chip = url.searchParams.get('chip') ?? 'All';

	const feed = chip === 'Recently added' ? recentlyAdded(user.id, 48) : homeFeed(user.id);
	const filtered = applyChip(feed, chip);

	const shelves: Shelf[] = [];
	if (chip === 'All') {
		const resume = continueWatching(user.id);
		if (resume.length > 0) shelves.push({ title: 'Continue watching', videos: resume });

		const fresh = recentlyAdded(user.id);
		if (fresh.length > 0) shelves.push({ title: 'Recently added', videos: fresh });

		const top = topAffinityChannel(user.id);
		if (top) {
			const channel = db
				.select({ title: sources.title, slug: sources.slug })
				.from(sources)
				.where(eq(sources.ytId, top.ytChannelId))
				.get();
			const more = videosForChannel(user.id, top.ytChannelId, { limit: 12 });
			if (channel && more.length > 0) {
				shelves.push({
					title: `Because you watch ${channel.title}`,
					href: `/channel/${channel.slug}`,
					videos: more
				});
			}
		}
	}

	const libraryEmpty =
		db
			.select({ n: sql<number>`count(*)` })
			.from(videos)
			.get()?.n === 0;

	return {
		title: 'open-yt',
		chips: CHIPS,
		chip,
		feed: filtered,
		shelves,
		libraryEmpty,
		isAdmin: user.role === 'admin'
	};
};

function applyChip<
	T extends { positionS: number | null; completed: boolean; durationS: number | null }
>(feed: T[], chip: string) {
	switch (chip) {
		case 'Unwatched':
			return feed.filter((video) => !video.completed && !video.positionS);
		case 'Longest':
			return [...feed].sort((a, b) => (b.durationS ?? 0) - (a.durationS ?? 0));
		case 'Shortest':
			return [...feed].sort((a, b) => (a.durationS ?? 0) - (b.durationS ?? 0));
		case 'Recently added':
			return feed;
		default:
			return feed;
	}
}

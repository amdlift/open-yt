import { error, redirect } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { requireUser } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { sources, videos } from '$lib/server/db/schema';
import {
	isFollowing,
	likeStateFor,
	playlistVideos,
	relatedVideos,
	watchPositionFor
} from '$lib/server/queries';
import { getSettings } from '$lib/server/settings';
import type { ChapterData, SponsorSegmentData } from '$lib/types';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const user = requireUser(locals);
	const ytId = url.searchParams.get('v');
	if (!ytId) throw redirect(303, '/');

	const video = db.select().from(videos).where(eq(videos.ytId, ytId)).get();
	if (!video) throw error(404, 'That video is not in this library.');

	const channel = video.ytChannelId
		? db
				.select()
				.from(sources)
				.where(and(eq(sources.ytId, video.ytChannelId), eq(sources.kind, 'channel')))
				.get()
		: undefined;

	const listId = Number(url.searchParams.get('list') ?? '');
	const queue = Number.isInteger(listId) && listId > 0 ? playlistVideos(user.id, listId) : [];

	const settings = getSettings();

	return {
		title: `${video.title} — open-yt`,
		video: {
			id: video.id,
			ytId: video.ytId,
			title: video.title,
			description: video.description,
			durationS: video.durationS,
			uploadDate: video.uploadDate,
			viewCount: video.viewCount,
			status: video.status,
			resolution: video.resolution,
			fileSize: video.fileSize,
			// Cache key for the stream URL: changes when the file is replaced.
			downloadedAt: video.downloadedAt,
			failureReason: video.failureReason,
			hasSubtitles: Boolean(video.subtitlePath),
			chapters: parseJson<ChapterData[]>(video.chapters) ?? [],
			sponsorSegments: parseJson<SponsorSegmentData[]>(video.sponsorSegments) ?? []
		},
		channel: channel
			? {
					id: channel.id,
					slug: channel.slug,
					title: channel.title,
					handle: channel.handle,
					avatarUrl: channel.avatarUrl,
					subscriberCount: channel.subscriberCount,
					following: isFollowing(user.id, channel.id)
				}
			: null,
		related: relatedVideos(user.id, { id: video.id, ytChannelId: video.ytChannelId }),
		queue,
		listId: queue.length > 0 ? listId : null,
		likeState: likeStateFor(user.id, video.id),
		watch: watchPositionFor(user.id, video.id),
		autoSkipSponsors: settings.autoSkipSponsors,
		isAdmin: user.role === 'admin'
	};
};

function parseJson<T>(raw: string | null): T | null {
	if (!raw) return null;
	try {
		return JSON.parse(raw) as T;
	} catch {
		return null;
	}
}

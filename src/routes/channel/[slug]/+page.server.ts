import { error } from '@sveltejs/kit';
import { and, eq, sql } from 'drizzle-orm';
import { requireUser } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { sourceVideos, sources, videos } from '$lib/server/db/schema';
import { outer } from '$lib/server/db/outer';
import { avatarSrc, isFollowing, videosForChannel, videosForSource } from '$lib/server/queries';
import { retentionLabel } from '$lib/server/retention';
import type { PageServerLoad } from './$types';

const SORTS = ['newest', 'oldest', 'popular'] as const;
type Sort = (typeof SORTS)[number];

export const load: PageServerLoad = ({ locals, params, url }) => {
	const user = requireUser(locals);

	const source = db.select().from(sources).where(eq(sources.slug, params.slug)).get();
	if (!source) throw error(404, 'Unknown channel');

	const rawSort = url.searchParams.get('sort');
	const sort: Sort = SORTS.includes(rawSort as Sort) ? (rawSort as Sort) : 'newest';

	const list =
		source.kind === 'channel'
			? videosForChannel(user.id, source.ytId, { limit: 60, sort })
			: videosForSource(user.id, source.id);

	const counts = db
		.select({
			total: sql<number>`count(*)`,
			downloaded: sql<number>`sum(case when ${videos.status} = 'downloaded' then 1 else 0 end)`,
			bytes: sql<number>`coalesce(sum(${videos.fileSize}), 0)`
		})
		.from(sourceVideos)
		.innerJoin(videos, eq(videos.id, sourceVideos.videoId))
		.where(eq(sourceVideos.sourceId, source.id))
		.get();

	// Synced playlists that contain anything from this channel.
	const relatedPlaylists = db
		.select({
			id: sources.id,
			slug: sources.slug,
			title: sources.title,
			avatarUrl: avatarSrc,
			videoCount: sql<number>`(select count(*) from ${sourceVideos} where ${sourceVideos.sourceId} = ${outer(sources.id)})`
		})
		.from(sources)
		.where(
			and(
				eq(sources.kind, 'playlist'),
				sql`exists (
					select 1 from ${sourceVideos}
					inner join ${videos} on ${videos.id} = ${sourceVideos.videoId}
					where ${sourceVideos.sourceId} = ${outer(sources.id)} and ${videos.ytChannelId} = ${source.ytId}
				)`
			)
		)
		.all();

	return {
		title: `${source.title} — open-yt`,
		source: {
			id: source.id,
			kind: source.kind,
			slug: source.slug,
			ytId: source.ytId,
			handle: source.handle,
			title: source.title,
			description: source.description,
			avatarUrl: source.avatarPath ? `/api/sources/${source.id}/image` : null,
			bannerUrl: source.bannerPath ? `/api/sources/${source.id}/image?kind=banner` : null,
			subscriberCount: source.subscriberCount,
			quality: source.quality,
			retentionLabel: retentionLabel(source.retentionDays),
			backfillDays: source.backfillDays,
			enabled: source.enabled,
			lastSyncedAt: source.lastSyncedAt,
			url: source.url
		},
		following: isFollowing(user.id, source.id),
		videos: list,
		playlists: relatedPlaylists,
		stats: counts ?? { total: 0, downloaded: 0, bytes: 0 },
		sort,
		isAdmin: user.role === 'admin'
	};
};

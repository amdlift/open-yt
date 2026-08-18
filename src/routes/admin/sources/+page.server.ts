import { sql } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { sourceVideos, sources, videos } from '$lib/server/db/schema';
import { outer } from '$lib/server/db/outer';
import { avatarSrc } from '$lib/server/queries';
import { eq } from 'drizzle-orm';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const rows = db
		.select({
			id: sources.id,
			kind: sources.kind,
			slug: sources.slug,
			handle: sources.handle,
			title: sources.title,
			avatarUrl: avatarSrc,
			url: sources.url,
			quality: sources.quality,
			retentionDays: sources.retentionDays,
			backfillDays: sources.backfillDays,
			enabled: sources.enabled,
			lastSyncedAt: sources.lastSyncedAt,
			lastSyncError: sources.lastSyncError,
			videoCount: sql<number>`(select count(*) from ${sourceVideos} where ${sourceVideos.sourceId} = ${outer(sources.id)})`,
			downloadedCount: sql<number>`(
				select count(*) from ${sourceVideos}
				inner join ${videos} on ${videos.id} = ${sourceVideos.videoId}
				where ${sourceVideos.sourceId} = ${outer(sources.id)} and ${videos.status} = 'downloaded'
			)`,
			bytes: sql<number>`coalesce((
				select sum(${videos.fileSize}) from ${sourceVideos}
				inner join ${videos} on ${videos.id} = ${sourceVideos.videoId}
				where ${sourceVideos.sourceId} = ${outer(sources.id)}
			), 0)`
		})
		.from(sources)
		.orderBy(sources.title)
		.all();

	return { title: 'Sources — admin', sources: rows };
};

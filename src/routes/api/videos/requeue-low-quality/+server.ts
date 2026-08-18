import { json } from '@sveltejs/kit';
import { and, eq, isNotNull } from 'drizzle-orm';
import { requireApiAdmin } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { sourceVideos, sources, videos } from '$lib/server/db/schema';
import { effectivePolicy, sourcesForVideo } from '$lib/server/library';
import { enqueueVideoDownload } from '$lib/server/jobs';
import { wake } from '$lib/server/queue';
import { QUALITY_HEIGHTS } from '$lib/server/ytdlp';
import type { RequestHandler } from './$types';

/** Parses the stored `1080p` / `360p` label back to a number; `audio` has no height. */
function heightOf(resolution: string | null): number | null {
	if (!resolution) return null;
	const match = /^(\d+)p$/.exec(resolution.trim());
	return match ? Number(match[1]) : null;
}

/**
 * Re-downloads anything that landed below the quality its source asks for. Needed because
 * downloads made while yt-dlp was restricted to the `android` client are all 360p regardless of
 * the configured quality.
 */
export const POST: RequestHandler = ({ locals }) => {
	requireApiAdmin(locals);

	const rows = db
		.selectDistinct({ id: videos.id, title: videos.title, resolution: videos.resolution })
		.from(videos)
		.innerJoin(sourceVideos, eq(sourceVideos.videoId, videos.id))
		.innerJoin(sources, eq(sources.id, sourceVideos.sourceId))
		.where(and(eq(videos.status, 'downloaded'), isNotNull(videos.mediaPath)))
		.all();

	let queued = 0;
	let alreadyFine = 0;
	let unknown = 0;

	for (const row of rows) {
		const { quality } = effectivePolicy(sourcesForVideo(row.id));
		if (quality === 'audio') {
			alreadyFine += 1;
			continue;
		}

		const target = QUALITY_HEIGHTS[quality];
		const actual = heightOf(row.resolution);

		// A null height means it was stored before the probe existed, so it cannot be judged;
		// requeue those too, since they date from the 360p-only era.
		if (actual === null) {
			unknown += 1;
			if (enqueueVideoDownload({ id: row.id, title: row.title }, 20) !== null) queued += 1;
			continue;
		}

		if (!target || actual >= target) {
			alreadyFine += 1;
			continue;
		}

		if (enqueueVideoDownload({ id: row.id, title: row.title }, 20) !== null) queued += 1;
	}

	if (queued > 0) wake();

	return json({ scanned: rows.length, queued, alreadyFine, unknownResolution: unknown });
};

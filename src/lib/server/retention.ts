import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { db } from './db';
import { likes, sourceVideos, sources, userPlaylistItems, videos, watchHistory } from './db/schema';
import { outer } from './db/outer';
import { removeVideoFiles } from './media';

export const DAY_S = 86400;

export type RetentionInput = {
	uploadDate: string | null;
	downloadedAt: number | null;
	retentionDays: (number | null)[];
	isLiked: boolean;
	inPlaylist: boolean;
	partiallyWatched: boolean;
};

export type RetentionVerdict = { expire: boolean; reason: string };

/**
 * A video survives while ANY of its sources still wants it, and saved videos are never
 * reclaimed. Age runs from the upload date, falling back to the download date for
 * videos whose upload date YouTube did not report.
 */
export function evaluateRetention(input: RetentionInput, nowS: number): RetentionVerdict {
	if (input.retentionDays.length === 0) return { expire: false, reason: 'no source' };
	if (input.retentionDays.some((days) => days === null || days <= 0))
		return { expire: false, reason: 'kept forever' };

	const ageS = videoAgeSeconds(input, nowS);
	if (ageS === null) return { expire: false, reason: 'unknown age' };

	const longestDays = Math.max(...(input.retentionDays as number[]));
	if (ageS <= longestDays * DAY_S) return { expire: false, reason: 'within retention' };

	if (input.isLiked) return { expire: false, reason: 'liked' };
	if (input.inPlaylist) return { expire: false, reason: 'in a playlist' };
	if (input.partiallyWatched) return { expire: false, reason: 'partially watched' };

	return { expire: true, reason: `older than ${longestDays} days` };
}

function videoAgeSeconds(input: RetentionInput, nowS: number) {
	if (input.uploadDate) {
		const uploadedS = Math.floor(Date.parse(`${input.uploadDate}T00:00:00Z`) / 1000);
		if (Number.isFinite(uploadedS)) return nowS - uploadedS;
	}
	if (input.downloadedAt) return nowS - input.downloadedAt;
	return null;
}

export function computeExpiresAt(uploadDate: string | null, retentionDays: number | null) {
	if (!retentionDays || retentionDays <= 0 || !uploadDate) return null;
	const uploadedS = Math.floor(Date.parse(`${uploadDate}T00:00:00Z`) / 1000);
	if (!Number.isFinite(uploadedS)) return null;
	return uploadedS + retentionDays * DAY_S;
}

export type SweepResult = { expired: number; keptSaved: number; freedBytes: number };

export async function sweepRetention(): Promise<SweepResult> {
	const nowS = Math.floor(Date.now() / 1000);

	const candidates = db
		.select({
			id: videos.id,
			mediaPath: videos.mediaPath,
			uploadDate: videos.uploadDate,
			downloadedAt: videos.downloadedAt,
			fileSize: videos.fileSize,
			retentionDays: sql<string>`group_concat(coalesce(${sources.retentionDays}, 'null'))`,
			likeCount: sql<number>`(select count(*) from ${likes} where ${likes.videoId} = ${outer(videos.id)} and ${likes.value} = 1)`,
			playlistCount: sql<number>`(select count(*) from ${userPlaylistItems} where ${userPlaylistItems.videoId} = ${outer(videos.id)})`,
			partialCount: sql<number>`(select count(*) from ${watchHistory} where ${watchHistory.videoId} = ${outer(videos.id)} and ${watchHistory.positionS} > 5 and ${watchHistory.completed} = 0)`
		})
		.from(videos)
		.innerJoin(sourceVideos, eq(sourceVideos.videoId, videos.id))
		.innerJoin(sources, eq(sources.id, sourceVideos.sourceId))
		.where(and(eq(videos.status, 'downloaded'), isNotNull(videos.mediaPath)))
		.groupBy(videos.id)
		.all();

	const result: SweepResult = { expired: 0, keptSaved: 0, freedBytes: 0 };

	for (const row of candidates) {
		const retentionDays = row.retentionDays
			.split(',')
			.map((value) => (value === 'null' ? null : Number(value)));

		const verdict = evaluateRetention(
			{
				uploadDate: row.uploadDate,
				downloadedAt: row.downloadedAt,
				retentionDays,
				isLiked: row.likeCount > 0,
				inPlaylist: row.playlistCount > 0,
				partiallyWatched: row.partialCount > 0
			},
			nowS
		);

		if (!verdict.expire) {
			if (['liked', 'in a playlist', 'partially watched'].includes(verdict.reason)) {
				result.keptSaved += 1;
			}
			continue;
		}

		if (row.mediaPath) await removeVideoFiles(row.mediaPath);
		db.update(videos)
			.set({ status: 'expired', mediaPath: null, fileSize: null, expiresAt: nowS })
			.where(eq(videos.id, row.id))
			.run();

		result.expired += 1;
		result.freedBytes += row.fileSize ?? 0;
	}

	return result;
}

export function retentionLabel(days: number | null) {
	if (!days || days <= 0) return 'Keep forever';
	if (days === 1) return '1 day';
	if (days % 365 === 0) return `${days / 365} year${days === 365 ? '' : 's'}`;
	if (days % 30 === 0) return `${days / 30} month${days === 30 ? '' : 's'}`;
	if (days % 7 === 0) return `${days / 7} week${days === 7 ? '' : 's'}`;
	return `${days} days`;
}

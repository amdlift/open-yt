import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from './db';
import { sourceVideos, sources, videos } from './db/schema';
import { QUALITY_HEIGHTS, type VideoMeta } from './ytdlp';
import { computeExpiresAt } from './retention';
import { slugify } from './paths';

export type Source = typeof sources.$inferSelect;
export type Video = typeof videos.$inferSelect;

export function uniqueSlug(title: string, ytId: string) {
	const base = slugify(title, ytId.toLowerCase());
	for (let attempt = 0; attempt < 50; attempt++) {
		const candidate = attempt === 0 ? base : `${base}-${attempt + 1}`;
		const clash = db
			.select({ id: sources.id })
			.from(sources)
			.where(eq(sources.slug, candidate))
			.get();
		if (!clash) return candidate;
	}
	return `${base}-${ytId.slice(-6).toLowerCase()}`;
}

export function getSourceBySlugOrYtId(key: string) {
	return db
		.select()
		.from(sources)
		.where(
			key.startsWith('@')
				? eq(sources.handle, key)
				: sql`${sources.slug} = ${key} or ${sources.ytId} = ${key}`
		)
		.get();
}

export function findExistingVideoIds(ytIds: string[]) {
	if (ytIds.length === 0) return new Map<string, Video>();
	const found = new Map<string, Video>();
	for (let i = 0; i < ytIds.length; i += 400) {
		const chunk = ytIds.slice(i, i + 400);
		for (const row of db.select().from(videos).where(inArray(videos.ytId, chunk)).all()) {
			found.set(row.ytId, row);
		}
	}
	return found;
}

export function upsertVideoMeta(meta: VideoMeta, retentionDays: number | null) {
	const values = {
		ytId: meta.ytId,
		ytChannelId: meta.ytChannelId,
		channelName: meta.channelName,
		title: meta.title,
		description: meta.description,
		durationS: meta.durationS,
		uploadDate: meta.uploadDate,
		viewCount: meta.viewCount,
		likeCount: meta.likeCount,
		chapters: meta.chapters ? JSON.stringify(meta.chapters) : null,
		expiresAt: computeExpiresAt(meta.uploadDate, retentionDays)
	};

	return db
		.insert(videos)
		.values(values)
		.onConflictDoUpdate({
			target: videos.ytId,
			set: {
				title: values.title,
				description: values.description,
				durationS: values.durationS,
				uploadDate: values.uploadDate,
				viewCount: values.viewCount,
				likeCount: values.likeCount,
				channelName: values.channelName,
				ytChannelId: values.ytChannelId,
				chapters: values.chapters,
				expiresAt: values.expiresAt
			}
		})
		.returning()
		.get();
}

export function linkSourceVideo(sourceId: number, videoId: number, position: number | null) {
	db.insert(sourceVideos)
		.values({ sourceId, videoId, position })
		.onConflictDoUpdate({
			target: [sourceVideos.sourceId, sourceVideos.videoId],
			set: { position }
		})
		.run();
}

export function sourcesForVideo(videoId: number) {
	return db
		.select({ source: sources })
		.from(sourceVideos)
		.innerJoin(sources, eq(sources.id, sourceVideos.sourceId))
		.where(eq(sourceVideos.videoId, videoId))
		.all()
		.map((row) => row.source);
}

/** When a video belongs to several sources the most generous settings win. */
export function effectivePolicy(linked: Source[]) {
	if (linked.length === 0) return { quality: '1080p', retentionDays: null as number | null };

	const quality = linked
		.map((s) => s.quality)
		.reduce((best, next) => (qualityRank(next) > qualityRank(best) ? next : best));

	const retentionDays = linked.some((s) => !s.retentionDays || s.retentionDays <= 0)
		? null
		: Math.max(...linked.map((s) => s.retentionDays as number));

	return { quality, retentionDays };
}

function qualityRank(quality: string) {
	return QUALITY_HEIGHTS[quality] ?? 0;
}

export function primaryChannelSlug(videoId: number, fallback: string) {
	const linked = sourcesForVideo(videoId);
	const channel = linked.find((s) => s.kind === 'channel') ?? linked[0];
	return channel?.slug ?? slugify(fallback, 'unknown');
}

export function markVideoStatus(videoId: number, status: Video['status'], failureReason?: string) {
	db.update(videos)
		.set({ status, failureReason: failureReason ?? null })
		.where(eq(videos.id, videoId))
		.run();
}

export function videoByYtId(ytId: string) {
	return db.select().from(videos).where(eq(videos.ytId, ytId)).get();
}

export function isLinked(sourceId: number, videoId: number) {
	return (
		db
			.select({ videoId: sourceVideos.videoId })
			.from(sourceVideos)
			.where(and(eq(sourceVideos.sourceId, sourceId), eq(sourceVideos.videoId, videoId)))
			.get() !== undefined
	);
}

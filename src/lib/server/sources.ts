import { dirname } from 'node:path';
import { error } from '@sveltejs/kit';
import { eq, inArray, sql } from 'drizzle-orm';
import { db } from './db';
import { sourceVideos, sources, userFollows, users, videos } from './db/schema';
import { outer } from './db/outer';
import { cacheSourceImage } from './images';
import { enqueueSourceSync } from './jobs';
import { uniqueSlug } from './library';
import { removeVideoDir } from './media';
import { wake } from './queue';
import { getSettings, QUALITIES } from './settings';
import { resolveSource } from './ytdlp';

export type CreateSourceInput = {
	url: string;
	quality?: string;
	retentionDays?: number | null;
	backfillDays?: number;
};

export function validateQuality(value: unknown, fallback: string) {
	return typeof value === 'string' && (QUALITIES as readonly string[]).includes(value)
		? value
		: fallback;
}

export function validateDays(value: unknown, fallback: number, max = 3650) {
	const days = Number(value);
	if (!Number.isFinite(days)) return fallback;
	return Math.min(max, Math.max(0, Math.round(days)));
}

/** Retention of 0 (or null) means "keep forever". */
export function validateRetention(value: unknown, fallback: number | null) {
	if (value === null || value === 'forever' || value === 0 || value === '0') return null;
	if (value === undefined) return fallback;
	const days = Number(value);
	if (!Number.isFinite(days) || days <= 0) return null;
	return Math.min(3650, Math.round(days));
}

export async function createSource(input: CreateSourceInput, addedBy: number) {
	const settings = getSettings();
	const resolved = await resolveSource(input.url);

	const existing = db.select().from(sources).where(eq(sources.ytId, resolved.ytId)).get();
	if (existing) throw error(409, `${existing.title} is already being downloaded.`);

	const slug = uniqueSlug(resolved.title, resolved.ytId);
	const [avatarPath, bannerPath] = await Promise.all([
		cacheSourceImage(resolved.avatarUrl, slug, 'avatar'),
		cacheSourceImage(resolved.bannerUrl, slug, 'banner')
	]);

	const created = db.transaction((tx) => {
		const row = tx
			.insert(sources)
			.values({
				kind: resolved.kind,
				ytId: resolved.ytId,
				slug,
				handle: resolved.handle,
				title: resolved.title,
				description: resolved.description,
				url: resolved.url,
				avatarUrl: resolved.avatarUrl,
				bannerUrl: resolved.bannerUrl,
				avatarPath,
				bannerPath,
				subscriberCount: resolved.subscriberCount,
				quality: validateQuality(input.quality, settings.defaultQuality),
				retentionDays: validateRetention(input.retentionDays, settings.defaultRetentionDays),
				backfillDays: validateDays(input.backfillDays, settings.defaultBackfillDays),
				addedBy
			})
			.returning()
			.get();

		// The library is shared, so everyone starts subscribed to whatever an admin adds.
		const everyone = tx.select({ id: users.id }).from(users).all();
		if (everyone.length > 0) {
			tx.insert(userFollows)
				.values(everyone.map((user) => ({ userId: user.id, sourceId: row.id })))
				.onConflictDoNothing()
				.run();
		}

		return row;
	});

	enqueueSourceSync(created, 0);
	wake();

	return created;
}

/**
 * Videos keep existing after their last source is removed so history and playlists survive.
 * Purging is explicit: it deletes the files and the rows for anything now untracked.
 */
export async function purgeOrphanedVideos() {
	const orphans = db
		.select({ id: videos.id, mediaPath: videos.mediaPath })
		.from(videos)
		.where(
			sql`not exists (select 1 from ${sourceVideos} where ${sourceVideos.videoId} = ${outer(videos.id)})`
		)
		.all();

	for (const video of orphans) {
		if (video.mediaPath) await removeVideoDir(dirname(video.mediaPath));
	}
	if (orphans.length > 0) {
		db.delete(videos)
			.where(
				inArray(
					videos.id,
					orphans.map((video) => video.id)
				)
			)
			.run();
	}

	return orphans.length;
}

export function followAllSources(userId: number) {
	const all = db.select({ id: sources.id }).from(sources).all();
	if (all.length === 0) return;
	db.insert(userFollows)
		.values(all.map((source) => ({ userId, sourceId: source.id })))
		.onConflictDoNothing()
		.run();
}

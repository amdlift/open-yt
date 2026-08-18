import { mkdir } from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import { db } from './db';
import { sources, videos } from './db/schema';
import { cacheSourceImage } from './images';
import { discoverDownloadedFiles, probeVideoHeight, resolutionLabel, toAbsolute } from './media';
import { videoDir } from './paths';
import { enqueue, registerHandler, type JobContext } from './queue';
import { computeExpiresAt, DAY_S, sweepRetention } from './retention';
import { getSettings } from './settings';
import { fetchSponsorSegments } from './sponsorblock';
import { downloadVideo, fetchVideoMeta, listEntries, YtDlpError, type VideoMeta } from './ytdlp';
import {
	effectivePolicy,
	findExistingVideoIds,
	linkSourceVideo,
	markVideoStatus,
	primaryChannelSlug,
	sourcesForVideo,
	upsertVideoMeta,
	type Source
} from './library';

const PAGE_SIZE = 30;
const MAX_PAGES = 40;
const OLDER_TOLERANCE = 4;

const UNAVAILABLE_PATTERNS = [
	'video unavailable',
	'private video',
	'members-only',
	'this video is not available',
	'removed by the uploader',
	'account associated with this video has been terminated',
	'video has been removed',
	'is not available in your country'
];

function isUnavailable(message: string) {
	const lower = message.toLowerCase();
	return UNAVAILABLE_PATTERNS.some((pattern) => lower.includes(pattern));
}

export function enqueueSourceSync(source: Pick<Source, 'id' | 'title'>, priority = 5) {
	return enqueue({
		kind: 'sync_source',
		payload: { sourceId: source.id },
		label: `Sync ${source.title}`,
		dedupeKey: `sync:${source.id}`,
		priority
	});
}

export function enqueueVideoDownload(video: { id: number; title: string }, priority = 10) {
	const jobId = enqueue({
		kind: 'download_video',
		payload: { videoId: video.id },
		label: video.title,
		dedupeKey: `download:${video.id}`,
		priority
	});
	if (jobId !== null) markVideoStatus(video.id, 'queued');
	return jobId;
}

export function enqueueCleanup(priority = 1) {
	return enqueue({
		kind: 'cleanup',
		label: 'Apply retention policy',
		dedupeKey: 'cleanup',
		priority,
		maxAttempts: 1
	});
}

async function handleSyncSource({ job, signal, setProgress }: JobContext) {
	const { sourceId } = JSON.parse(job.payload) as { sourceId: number };
	const source = db.select().from(sources).where(eq(sources.id, sourceId)).get();
	if (!source) return;

	const cutoffS = Math.floor(Date.now() / 1000) - source.backfillDays * DAY_S;
	let olderStreak = 0;
	let discovered = 0;
	let queued = 0;

	await refreshSourceImages(source);

	try {
		for (let page = 0; page < MAX_PAGES; page++) {
			if (signal.aborted) break;

			const start = page * PAGE_SIZE + 1;
			const entries = await listEntries(source.url, start, start + PAGE_SIZE - 1, signal);
			if (entries.length === 0) break;

			const known = findExistingVideoIds(entries.map((entry) => entry.ytId));

			for (const [index, entry] of entries.entries()) {
				if (signal.aborted) break;

				const existing = known.get(entry.ytId);
				let meta: VideoMeta | null = null;
				let uploadDate = existing?.uploadDate ?? null;

				if (!existing) {
					try {
						meta = await fetchVideoMeta(entry.ytId, signal);
					} catch (err) {
						if (err instanceof YtDlpError && isUnavailable(err.message)) continue;
						throw err;
					}
					if (meta.isLive) continue;
					uploadDate = meta.uploadDate;
				}

				const uploadedS = uploadDate ? Date.parse(`${uploadDate}T00:00:00Z`) / 1000 : null;
				const tooOld = uploadedS !== null && uploadedS < cutoffS;

				// Channel tabs are newest-first, so a run of old videos means we are past the window.
				// Pinned videos break strict ordering, hence the tolerance instead of an instant break.
				if (tooOld) {
					olderStreak += 1;
					if (source.kind === 'channel' && olderStreak >= OLDER_TOLERANCE) {
						page = MAX_PAGES;
						break;
					}
					continue;
				}
				olderStreak = 0;

				const otherSources = existing
					? sourcesForVideo(existing.id).filter((s) => s.id !== source.id)
					: [];
				const policy = effectivePolicy([source, ...otherSources]);

				const row = meta ? upsertVideoMeta(meta, policy.retentionDays) : existing!;
				linkSourceVideo(source.id, row.id, source.kind === 'playlist' ? start + index : null);
				discovered += 1;

				if (row.status === 'pending' || row.status === 'failed') {
					if (enqueueVideoDownload({ id: row.id, title: row.title }) !== null) queued += 1;
				}

				setProgress({ pct: null, speed: `${discovered} found`, eta: `${queued} queued` });
			}
		}

		db.update(sources)
			.set({ lastSyncedAt: Math.floor(Date.now() / 1000), lastSyncError: null })
			.where(eq(sources.id, source.id))
			.run();
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		db.update(sources)
			.set({ lastSyncedAt: Math.floor(Date.now() / 1000), lastSyncError: message.slice(0, 500) })
			.where(eq(sources.id, source.id))
			.run();
		throw err;
	}
}

/** Channel art is re-fetched only when it is missing, so a sync stays cheap. */
async function refreshSourceImages(source: Source) {
	if (source.avatarPath && source.bannerPath) return;

	const [avatarPath, bannerPath] = await Promise.all([
		source.avatarPath ?? cacheSourceImage(source.avatarUrl, source.slug, 'avatar'),
		source.bannerPath ?? cacheSourceImage(source.bannerUrl, source.slug, 'banner')
	]);

	if (avatarPath === source.avatarPath && bannerPath === source.bannerPath) return;

	db.update(sources).set({ avatarPath, bannerPath }).where(eq(sources.id, source.id)).run();
}

async function handleDownloadVideo({ job, signal, setProgress }: JobContext) {
	const { videoId } = JSON.parse(job.payload) as { videoId: number };
	const video = db.select().from(videos).where(eq(videos.id, videoId)).get();
	if (!video) return;

	const linked = sourcesForVideo(video.id);
	if (linked.length === 0) {
		markVideoStatus(video.id, 'pending', 'No source is tracking this video.');
		return;
	}

	const policy = effectivePolicy(linked);
	const dir = videoDir(primaryChannelSlug(video.id, video.channelName ?? 'unknown'), video.ytId);

	markVideoStatus(video.id, 'downloading');
	await mkdir(dir, { recursive: true });

	try {
		await downloadVideo({
			ytId: video.ytId,
			quality: policy.quality,
			outDir: dir,
			signal,
			onProgress: (progress) => setProgress(progress)
		});
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		markVideoStatus(
			video.id,
			isUnavailable(message) ? 'unavailable' : 'failed',
			message.slice(0, 500)
		);
		if (isUnavailable(message)) return;
		throw err;
	}

	const files = await discoverDownloadedFiles(dir);
	if (!files.media) throw new Error('yt-dlp finished but no media file was written.');

	const sponsorSegments = await loadSponsorSegments(video.ytId);
	const height = await probeVideoHeight(toAbsolute(files.media));

	db.update(videos)
		.set({
			status: 'downloaded',
			mediaPath: files.media,
			thumbPath: files.thumb ?? video.thumbPath,
			subtitlePath: files.subtitle,
			fileSize: files.sizeBytes,
			// The measured height, not the requested ceiling — YouTube does not always have it.
			resolution: resolutionLabel(height, policy.quality),
			sponsorSegments: sponsorSegments ? JSON.stringify(sponsorSegments) : null,
			downloadedAt: Math.floor(Date.now() / 1000),
			failureReason: null,
			expiresAt: computeExpiresAt(video.uploadDate, policy.retentionDays)
		})
		.where(eq(videos.id, video.id))
		.run();
}

async function loadSponsorSegments(ytId: string) {
	const categories = getSettings().sponsorblockCategories;
	if (categories.length === 0) return null;
	try {
		const segments = await fetchSponsorSegments(ytId, categories);
		return segments.length > 0 ? segments : null;
	} catch {
		// SponsorBlock is a nice-to-have; a lookup failure must not fail the download.
		return null;
	}
}

async function handleCleanup({ setProgress }: JobContext) {
	const result = await sweepRetention();
	setProgress({
		pct: 100,
		speed: `${result.expired} expired`,
		eta: `${(result.freedBytes / 1024 ** 3).toFixed(2)} GB freed`
	});
}

async function handleRefreshMetadata({ job, signal }: JobContext) {
	const { videoId } = JSON.parse(job.payload) as { videoId: number };
	const video = db.select().from(videos).where(eq(videos.id, videoId)).get();
	if (!video) return;
	const meta = await fetchVideoMeta(video.ytId, signal);
	const policy = effectivePolicy(sourcesForVideo(video.id));
	upsertVideoMeta(meta, policy.retentionDays);
}

let registered = false;

export function registerJobHandlers() {
	if (registered) return;
	registered = true;
	registerHandler('sync_source', handleSyncSource);
	registerHandler('download_video', handleDownloadVideo);
	registerHandler('cleanup', handleCleanup);
	registerHandler('refresh_metadata', handleRefreshMetadata);
}

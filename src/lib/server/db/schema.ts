import { sql } from 'drizzle-orm';
import {
	index,
	integer,
	primaryKey,
	sqliteTable,
	text,
	unique,
	real
} from 'drizzle-orm/sqlite-core';

const now = sql`(unixepoch())`;

export const users = sqliteTable('users', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	username: text('username').notNull().unique(),
	passwordHash: text('password_hash').notNull(),
	role: text('role', { enum: ['admin', 'user'] })
		.notNull()
		.default('user'),
	avatarColor: text('avatar_color').notNull().default('#3ea6ff'),
	createdAt: integer('created_at').notNull().default(now)
});

export const sessions = sqliteTable(
	'sessions',
	{
		token: text('token').primaryKey(),
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		expiresAt: integer('expires_at').notNull(),
		createdAt: integer('created_at').notNull().default(now)
	},
	(t) => [index('sessions_user_idx').on(t.userId)]
);

export const sources = sqliteTable(
	'sources',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		kind: text('kind', { enum: ['channel', 'playlist'] })
			.notNull()
			.default('channel'),
		ytId: text('yt_id').notNull().unique(),
		slug: text('slug').notNull().unique(),
		handle: text('handle'),
		title: text('title').notNull(),
		description: text('description'),
		url: text('url').notNull(),
		avatarUrl: text('avatar_url'),
		bannerUrl: text('banner_url'),
		avatarPath: text('avatar_path'),
		bannerPath: text('banner_path'),
		subscriberCount: integer('subscriber_count'),
		quality: text('quality').notNull().default('1080p'),
		retentionDays: integer('retention_days'),
		backfillDays: integer('backfill_days').notNull().default(30),
		enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
		addedBy: integer('added_by').references(() => users.id, { onDelete: 'set null' }),
		lastSyncedAt: integer('last_synced_at'),
		lastSyncError: text('last_sync_error'),
		createdAt: integer('created_at').notNull().default(now)
	},
	(t) => [index('sources_enabled_idx').on(t.enabled)]
);

export const videos = sqliteTable(
	'videos',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		ytId: text('yt_id').notNull().unique(),
		ytChannelId: text('yt_channel_id'),
		channelName: text('channel_name'),
		title: text('title').notNull(),
		description: text('description'),
		durationS: integer('duration_s'),
		uploadDate: text('upload_date'),
		viewCount: integer('view_count'),
		likeCount: integer('like_count'),
		thumbPath: text('thumb_path'),
		mediaPath: text('media_path'),
		subtitlePath: text('subtitle_path'),
		sponsorSegments: text('sponsor_segments'),
		chapters: text('chapters'),
		fileSize: integer('file_size'),
		resolution: text('resolution'),
		status: text('status', {
			enum: ['pending', 'queued', 'downloading', 'downloaded', 'expired', 'failed', 'unavailable']
		})
			.notNull()
			.default('pending'),
		failureReason: text('failure_reason'),
		downloadedAt: integer('downloaded_at'),
		expiresAt: integer('expires_at'),
		createdAt: integer('created_at').notNull().default(now)
	},
	(t) => [
		index('videos_status_idx').on(t.status),
		index('videos_upload_idx').on(t.uploadDate),
		index('videos_channel_idx').on(t.ytChannelId)
	]
);

export const sourceVideos = sqliteTable(
	'source_videos',
	{
		sourceId: integer('source_id')
			.notNull()
			.references(() => sources.id, { onDelete: 'cascade' }),
		videoId: integer('video_id')
			.notNull()
			.references(() => videos.id, { onDelete: 'cascade' }),
		position: integer('position'),
		addedAt: integer('added_at').notNull().default(now)
	},
	(t) => [
		primaryKey({ columns: [t.sourceId, t.videoId] }),
		index('source_videos_video_idx').on(t.videoId)
	]
);

export const jobs = sqliteTable(
	'jobs',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		kind: text('kind', {
			enum: ['sync_source', 'download_video', 'cleanup', 'refresh_metadata']
		}).notNull(),
		payload: text('payload').notNull().default('{}'),
		dedupeKey: text('dedupe_key'),
		status: text('status', { enum: ['queued', 'running', 'done', 'failed', 'canceled'] })
			.notNull()
			.default('queued'),
		priority: integer('priority').notNull().default(0),
		attempts: integer('attempts').notNull().default(0),
		maxAttempts: integer('max_attempts').notNull().default(3),
		progressPct: real('progress_pct'),
		speed: text('speed'),
		eta: text('eta'),
		label: text('label'),
		error: text('error'),
		runAfter: integer('run_after').notNull().default(now),
		createdAt: integer('created_at').notNull().default(now),
		startedAt: integer('started_at'),
		finishedAt: integer('finished_at')
	},
	(t) => [
		index('jobs_status_idx').on(t.status, t.priority, t.runAfter),
		unique('jobs_dedupe_unq').on(t.dedupeKey)
	]
);

export const watchHistory = sqliteTable(
	'watch_history',
	{
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		videoId: integer('video_id')
			.notNull()
			.references(() => videos.id, { onDelete: 'cascade' }),
		positionS: real('position_s').notNull().default(0),
		completed: integer('completed', { mode: 'boolean' }).notNull().default(false),
		watchCount: integer('watch_count').notNull().default(1),
		lastWatchedAt: integer('last_watched_at').notNull().default(now)
	},
	(t) => [
		primaryKey({ columns: [t.userId, t.videoId] }),
		index('watch_history_recent_idx').on(t.userId, t.lastWatchedAt)
	]
);

export const likes = sqliteTable(
	'likes',
	{
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		videoId: integer('video_id')
			.notNull()
			.references(() => videos.id, { onDelete: 'cascade' }),
		value: integer('value').notNull(),
		createdAt: integer('created_at').notNull().default(now)
	},
	(t) => [primaryKey({ columns: [t.userId, t.videoId] }), index('likes_video_idx').on(t.videoId)]
);

export const userPlaylists = sqliteTable(
	'user_playlists',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		description: text('description'),
		visibility: text('visibility', { enum: ['private', 'shared'] })
			.notNull()
			.default('private'),
		isWatchLater: integer('is_watch_later', { mode: 'boolean' }).notNull().default(false),
		createdAt: integer('created_at').notNull().default(now)
	},
	(t) => [index('user_playlists_user_idx').on(t.userId)]
);

export const userPlaylistItems = sqliteTable(
	'user_playlist_items',
	{
		playlistId: integer('playlist_id')
			.notNull()
			.references(() => userPlaylists.id, { onDelete: 'cascade' }),
		videoId: integer('video_id')
			.notNull()
			.references(() => videos.id, { onDelete: 'cascade' }),
		position: real('position').notNull().default(0),
		addedAt: integer('added_at').notNull().default(now)
	},
	(t) => [
		primaryKey({ columns: [t.playlistId, t.videoId] }),
		index('user_playlist_items_video_idx').on(t.videoId)
	]
);

export const userFollows = sqliteTable(
	'user_follows',
	{
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		sourceId: integer('source_id')
			.notNull()
			.references(() => sources.id, { onDelete: 'cascade' }),
		notify: integer('notify', { mode: 'boolean' }).notNull().default(false),
		createdAt: integer('created_at').notNull().default(now)
	},
	(t) => [primaryKey({ columns: [t.userId, t.sourceId] })]
);

export const settings = sqliteTable('settings', {
	key: text('key').primaryKey(),
	value: text('value').notNull()
});

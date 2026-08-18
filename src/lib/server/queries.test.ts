import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const dataDir = mkdtempSync(join(tmpdir(), 'openyt-queries-'));
process.env.OPENYT_DATA_DIR = dataDir;

type Db = typeof import('./db').db;
type Schema = typeof import('./db/schema');
type Queries = typeof import('./queries');

let db: Db;
let schema: Schema;
let queries: Queries;

beforeAll(async () => {
	(await import('./db/migrate')).runMigrations();
	db = (await import('./db')).db;
	schema = await import('./db/schema');
	queries = await import('./queries');

	const user = db
		.insert(schema.users)
		.values({ username: 'tester', passwordHash: 'x', role: 'admin' })
		.returning()
		.get();

	const source = db
		.insert(schema.sources)
		.values({
			kind: 'channel',
			ytId: 'UCtest',
			slug: 'test-channel',
			title: 'Test Channel',
			url: 'https://www.youtube.com/@test/videos',
			avatarPath: '_sources/test-channel/avatar.jpg',
			retentionDays: 30,
			backfillDays: 30
		})
		.returning()
		.get();

	db.insert(schema.userFollows).values({ userId: user.id, sourceId: source.id }).run();

	// Two downloaded videos and one expired, all owned by the same source.
	const rows = [
		{ ytId: 'vid1', title: 'First', status: 'downloaded' as const, fileSize: 1000 },
		{ ytId: 'vid2', title: 'Second', status: 'downloaded' as const, fileSize: 2000 },
		{ ytId: 'vid3', title: 'Third', status: 'expired' as const, fileSize: null }
	].map((row) =>
		db
			.insert(schema.videos)
			.values({
				...row,
				ytChannelId: 'UCtest',
				channelName: 'Test Channel',
				durationS: 100,
				uploadDate: '2026-08-01',
				mediaPath: row.status === 'downloaded' ? `test-channel/${row.ytId}/media.mp4` : null,
				downloadedAt: Math.floor(Date.now() / 1000)
			})
			.returning()
			.get()
	);

	for (const video of rows) {
		db.insert(schema.sourceVideos).values({ sourceId: source.id, videoId: video.id }).run();
	}

	const playlist = db
		.insert(schema.userPlaylists)
		.values({ userId: user.id, name: 'Saved' })
		.returning()
		.get();

	db.insert(schema.userPlaylistItems)
		.values({ playlistId: playlist.id, videoId: rows[0].id, position: 1 })
		.run();

	db.insert(schema.watchHistory)
		.values({ userId: user.id, videoId: rows[1].id, positionS: 42, completed: false })
		.run();
});

afterAll(() => rmSync(dataDir, { recursive: true, force: true }));

/**
 * These assert real row counts rather than SQL text: drizzle leaves interpolated columns
 * unqualified in single-table selects, which used to make correlated subqueries bind to the
 * subquery's own table and silently undercount.
 */
describe('correlated subqueries stay bound to the outer row', () => {
	it('counts every video of a subscribed source', () => {
		const [subscription] = queries.subscriptionsForUser(1);
		expect(subscription.videoCount).toBe(3);
	});

	it('counts every item in a playlist', () => {
		const [playlist] = queries.playlistsForUser(1);
		expect(playlist.itemCount).toBe(1);
		expect(playlist.thumbVideoId).toBe(1);
	});

	it('finds channel matches with their video counts', () => {
		const results = queries.searchLibrary(1, 'test channel');
		expect(results.channels).toHaveLength(1);
		expect(results.channels[0].videoCount).toBe(3);
		expect(results.channels[0].followed).toBe(true);
	});

	it('serves the avatar from our own endpoint', () => {
		const [subscription] = queries.subscriptionsForUser(1);
		expect(subscription.avatarUrl).toBe('/api/sources/1/image');
	});
});

describe('library reads', () => {
	it('reports library totals', () => {
		expect(queries.libraryStats()).toMatchObject({
			total: 3,
			downloaded: 2,
			expired: 1,
			pending: 0,
			bytes: 3000
		});
	});

	it('returns downloaded and expired videos for a channel, newest first', () => {
		const videos = queries.videosForChannel(1, 'UCtest');
		expect(videos.map((video) => video.ytId)).toEqual(['vid3', 'vid2', 'vid1']);
		expect(videos[0].channelSlug).toBe('test-channel');
	});

	it('honours the oldest-first sort', () => {
		const videos = queries.videosForChannel(1, 'UCtest', { sort: 'oldest' });
		expect(videos.map((video) => video.ytId)).toEqual(['vid1', 'vid2', 'vid3']);
	});

	it('carries the viewer watch position onto cards', () => {
		const videos = queries.videosForChannel(1, 'UCtest');
		expect(videos.find((video) => video.ytId === 'vid2')?.positionS).toBe(42);
		expect(videos.find((video) => video.ytId === 'vid1')?.positionS).toBeNull();
	});

	it('lists only followed sources in the subscription feed', () => {
		expect(queries.subscriptionFeed(1)).toHaveLength(3);
	});

	it('matches videos through the full-text index', () => {
		expect(queries.searchLibrary(1, 'second').videos.map((v) => v.ytId)).toEqual(['vid2']);
		expect(queries.searchLibrary(1, 'seco').videos.map((v) => v.ytId)).toEqual(['vid2']);
		expect(queries.searchLibrary(1, 'nothingmatches').videos).toHaveLength(0);
	});

	it('suggests titles for the search bar', () => {
		expect(queries.suggestTerms('fir')).toContain('First');
	});
});

import { and, desc, eq, inArray, isNotNull, ne, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { db } from './db';
import {
	likes,
	sourceVideos,
	sources,
	userFollows,
	userPlaylistItems,
	userPlaylists,
	videos,
	watchHistory
} from './db/schema';
import { outer } from './db/outer';
import type { PlaylistSummary, SourceSummary, VideoCardData } from '$lib/types';

/**
 * Channel art is served from our own volume, so the browser never loads anything from
 * Google. A null path means nothing was cached and the UI draws a letter tile instead.
 */
export const avatarSrc = sql<
	string | null
>`case when ${outer(sources.avatarPath)} is not null then '/api/sources/' || ${outer(sources.id)} || '/image' end`;

export const bannerSrc = sql<
	string | null
>`case when ${outer(sources.bannerPath)} is not null then '/api/sources/' || ${outer(sources.id)} || '/image?kind=banner' end`;

/**
 * Videos are joined to their channel through videos.yt_channel_id so a card can link to
 * the channel page without walking the source_videos join table.
 */
function cardColumns(userId: number) {
	return {
		id: videos.id,
		ytId: videos.ytId,
		title: videos.title,
		durationS: videos.durationS,
		uploadDate: videos.uploadDate,
		viewCount: videos.viewCount,
		status: videos.status,
		channelName: videos.channelName,
		channelSlug: sources.slug,
		channelAvatar: avatarSrc,
		positionS: sql<number | null>`(
			select ${watchHistory.positionS} from ${watchHistory}
			where ${watchHistory.videoId} = ${outer(videos.id)} and ${watchHistory.userId} = ${userId}
		)`,
		completed: sql<number>`coalesce((
			select ${watchHistory.completed} from ${watchHistory}
			where ${watchHistory.videoId} = ${outer(videos.id)} and ${watchHistory.userId} = ${userId}
		), 0)`
	};
}

type RawCard = Omit<VideoCardData, 'completed'> & { completed: number };

function toCards(rows: RawCard[]): VideoCardData[] {
	return rows.map((row) => ({ ...row, completed: Boolean(row.completed) }));
}

const channelJoin = and(eq(sources.ytId, videos.ytChannelId), eq(sources.kind, 'channel'));

function baseCardQuery(userId: number) {
	return db.select(cardColumns(userId)).from(videos).leftJoin(sources, channelJoin);
}

/** Only videos linked to at least one source are library content. */
const inLibrary = sql`exists (select 1 from ${sourceVideos} where ${sourceVideos.videoId} = ${outer(videos.id)})`;

const playable = or(eq(videos.status, 'downloaded'), eq(videos.status, 'expired'));

export function subscriptionsForUser(userId: number): SourceSummary[] {
	return db
		.select({
			id: sources.id,
			kind: sources.kind,
			slug: sources.slug,
			handle: sources.handle,
			title: sources.title,
			avatarUrl: avatarSrc,
			videoCount: sql<number>`(select count(*) from ${sourceVideos} where ${sourceVideos.sourceId} = ${outer(sources.id)})`
		})
		.from(userFollows)
		.innerJoin(sources, eq(sources.id, userFollows.sourceId))
		.where(eq(userFollows.userId, userId))
		.orderBy(sources.title)
		.all();
}

export function isFollowing(userId: number, sourceId: number) {
	return (
		db
			.select({ sourceId: userFollows.sourceId })
			.from(userFollows)
			.where(and(eq(userFollows.userId, userId), eq(userFollows.sourceId, sourceId)))
			.get() !== undefined
	);
}

export type FeedCandidate = VideoCardData & {
	uploadedS: number | null;
	ytChannelId: string | null;
};

export function feedCandidates(userId: number, limit = 400): FeedCandidate[] {
	const rows = db
		.select({
			...cardColumns(userId),
			ytChannelId: videos.ytChannelId,
			uploadedS: sql<number | null>`unixepoch(${videos.uploadDate})`
		})
		.from(videos)
		.leftJoin(sources, channelJoin)
		.where(and(eq(videos.status, 'downloaded'), inLibrary))
		.orderBy(desc(videos.uploadDate), desc(videos.id))
		.limit(limit)
		.all();

	return rows.map((row) => ({ ...row, completed: Boolean(row.completed) }));
}

export function channelAffinity(userId: number): Map<string, number> {
	const rows = db
		.select({
			ytChannelId: videos.ytChannelId,
			weight: sql<number>`sum(case when ${watchHistory.completed} = 1 then 2.0 else 1.0 end)`
		})
		.from(watchHistory)
		.innerJoin(videos, eq(videos.id, watchHistory.videoId))
		.where(and(eq(watchHistory.userId, userId), isNotNull(videos.ytChannelId)))
		.groupBy(videos.ytChannelId)
		.all();

	const affinity = new Map<string, number>();
	for (const row of rows) if (row.ytChannelId) affinity.set(row.ytChannelId, row.weight);
	return affinity;
}

export function continueWatching(userId: number, limit = 12): VideoCardData[] {
	const rows = db
		.select(cardColumns(userId))
		.from(watchHistory)
		.innerJoin(videos, eq(videos.id, watchHistory.videoId))
		.leftJoin(sources, channelJoin)
		.where(
			and(
				eq(watchHistory.userId, userId),
				eq(watchHistory.completed, false),
				sql`${watchHistory.positionS} > 15`,
				eq(videos.status, 'downloaded')
			)
		)
		.orderBy(desc(watchHistory.lastWatchedAt))
		.limit(limit)
		.all();
	return toCards(rows);
}

export function recentlyAdded(userId: number, limit = 12): VideoCardData[] {
	const rows = baseCardQuery(userId)
		.where(and(eq(videos.status, 'downloaded'), isNotNull(videos.downloadedAt), inLibrary))
		.orderBy(desc(videos.downloadedAt))
		.limit(limit)
		.all();
	return toCards(rows);
}

export function videosForChannel(
	userId: number,
	ytChannelId: string,
	options: { limit?: number; offset?: number; sort?: 'newest' | 'oldest' | 'popular' } = {}
): VideoCardData[] {
	const { limit = 30, offset = 0, sort = 'newest' } = options;
	const order: SQL =
		sort === 'oldest'
			? sql`${videos.uploadDate} asc, ${videos.id} asc`
			: sort === 'popular'
				? sql`${videos.viewCount} desc nulls last`
				: sql`${videos.uploadDate} desc, ${videos.id} desc`;

	const rows = baseCardQuery(userId)
		.where(and(eq(videos.ytChannelId, ytChannelId), playable, inLibrary))
		.orderBy(order)
		.limit(limit)
		.offset(offset)
		.all();
	return toCards(rows);
}

export function videosForSource(userId: number, sourceId: number, limit = 100): VideoCardData[] {
	const rows = db
		.select(cardColumns(userId))
		.from(sourceVideos)
		.innerJoin(videos, eq(videos.id, sourceVideos.videoId))
		.leftJoin(sources, channelJoin)
		.where(and(eq(sourceVideos.sourceId, sourceId), playable))
		.orderBy(sql`${sourceVideos.position} asc nulls last`, desc(videos.uploadDate))
		.limit(limit)
		.all();
	return toCards(rows);
}

export function relatedVideos(
	userId: number,
	video: { id: number; ytChannelId: string | null },
	limit = 20
) {
	const sameChannel = video.ytChannelId
		? baseCardQuery(userId)
				.where(
					and(
						eq(videos.ytChannelId, video.ytChannelId),
						ne(videos.id, video.id),
						eq(videos.status, 'downloaded'),
						inLibrary
					)
				)
				.orderBy(desc(videos.uploadDate))
				.limit(limit)
				.all()
		: [];

	if (sameChannel.length >= limit) return toCards(sameChannel);

	const exclude = [video.id, ...sameChannel.map((row) => row.id)];
	const filler = baseCardQuery(userId)
		.where(and(eq(videos.status, 'downloaded'), inLibrary, notInArray(videos.id, exclude)))
		.orderBy(sql`random()`)
		.limit(limit - sameChannel.length)
		.all();

	return toCards([...sameChannel, ...filler]);
}

export function subscriptionFeed(userId: number, limit = 60): VideoCardData[] {
	const rows = baseCardQuery(userId)
		.where(
			and(
				playable,
				sql`exists (
					select 1 from ${sourceVideos}
					inner join ${userFollows} on ${userFollows.sourceId} = ${sourceVideos.sourceId}
					where ${sourceVideos.videoId} = ${outer(videos.id)} and ${userFollows.userId} = ${userId}
				)`
			)
		)
		.orderBy(desc(videos.uploadDate), desc(videos.id))
		.limit(limit)
		.all();
	return toCards(rows);
}

export function historyFeed(userId: number, limit = 100): VideoCardData[] {
	const rows = db
		.select(cardColumns(userId))
		.from(watchHistory)
		.innerJoin(videos, eq(videos.id, watchHistory.videoId))
		.leftJoin(sources, channelJoin)
		.where(eq(watchHistory.userId, userId))
		.orderBy(desc(watchHistory.lastWatchedAt))
		.limit(limit)
		.all();
	return toCards(rows);
}

export function likedFeed(userId: number, limit = 100): VideoCardData[] {
	const rows = db
		.select(cardColumns(userId))
		.from(likes)
		.innerJoin(videos, eq(videos.id, likes.videoId))
		.leftJoin(sources, channelJoin)
		.where(and(eq(likes.userId, userId), eq(likes.value, 1)))
		.orderBy(desc(likes.createdAt))
		.limit(limit)
		.all();
	return toCards(rows);
}

export function playlistsForUser(userId: number): PlaylistSummary[] {
	return db
		.select({
			id: userPlaylists.id,
			name: userPlaylists.name,
			visibility: userPlaylists.visibility,
			isWatchLater: userPlaylists.isWatchLater,
			itemCount: sql<number>`(select count(*) from ${userPlaylistItems} where ${userPlaylistItems.playlistId} = ${outer(userPlaylists.id)})`,
			thumbYtId: sql<string | null>`(
				select ${videos.ytId} from ${userPlaylistItems}
				inner join ${videos} on ${videos.id} = ${userPlaylistItems.videoId}
				where ${userPlaylistItems.playlistId} = ${outer(userPlaylists.id)}
				order by ${userPlaylistItems.position} limit 1
			)`,
			thumbVideoId: sql<number | null>`(
				select ${videos.id} from ${userPlaylistItems}
				inner join ${videos} on ${videos.id} = ${userPlaylistItems.videoId}
				where ${userPlaylistItems.playlistId} = ${outer(userPlaylists.id)}
				order by ${userPlaylistItems.position} limit 1
			)`
		})
		.from(userPlaylists)
		.where(eq(userPlaylists.userId, userId))
		.orderBy(desc(userPlaylists.isWatchLater), userPlaylists.name)
		.all();
}

export function playlistVideos(userId: number, playlistId: number): VideoCardData[] {
	const rows = db
		.select(cardColumns(userId))
		.from(userPlaylistItems)
		.innerJoin(videos, eq(videos.id, userPlaylistItems.videoId))
		.leftJoin(sources, channelJoin)
		.where(eq(userPlaylistItems.playlistId, playlistId))
		.orderBy(userPlaylistItems.position)
		.all();
	return toCards(rows);
}

export function watchLaterPlaylist(userId: number) {
	return db
		.select()
		.from(userPlaylists)
		.where(and(eq(userPlaylists.userId, userId), eq(userPlaylists.isWatchLater, true)))
		.get();
}

export type LibrarySearch = {
	videos: VideoCardData[];
	channels: SourceSummary[];
	playlists: PlaylistSummary[];
};

/** FTS5 needs its own quoting; each term becomes a prefix match so "mkb" finds "MKBHD". */
export function toFtsQuery(input: string) {
	const terms = input
		.toLowerCase()
		.replace(/["*()]/g, ' ')
		.split(/\s+/)
		.filter(Boolean)
		.map((term) => `"${term}"*`);
	return terms.join(' AND ');
}

export function searchLibrary(userId: number, query: string, limit = 40): LibrarySearch {
	const fts = toFtsQuery(query);
	const like = `%${query.trim()}%`;

	const matched = fts
		? (db.all(
				sql`select rowid as id from videos_fts where videos_fts match ${fts} order by rank limit ${limit}`
			) as { id: number }[])
		: [];

	const ids = matched.map((row) => row.id);
	const rows =
		ids.length > 0
			? baseCardQuery(userId)
					.where(and(inArray(videos.id, ids), playable))
					.all()
			: [];

	// FTS returns ids in relevance order; re-apply it after the join.
	const rank = new Map(ids.map((id, index) => [id, index]));
	rows.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));

	const channels = db
		.select({
			id: sources.id,
			kind: sources.kind,
			slug: sources.slug,
			handle: sources.handle,
			title: sources.title,
			avatarUrl: avatarSrc,
			videoCount: sql<number>`(select count(*) from ${sourceVideos} where ${sourceVideos.sourceId} = ${outer(sources.id)})`,
			followed: sql<number>`exists (select 1 from ${userFollows} where ${userFollows.sourceId} = ${outer(sources.id)} and ${userFollows.userId} = ${userId})`
		})
		.from(sources)
		.where(
			or(
				sql`lower(${sources.title}) like lower(${like})`,
				sql`lower(${sources.handle}) like lower(${like})`
			)
		)
		.limit(8)
		.all()
		.map((row) => ({ ...row, followed: Boolean(row.followed) }));

	const playlists = db
		.select({
			id: userPlaylists.id,
			name: userPlaylists.name,
			visibility: userPlaylists.visibility,
			isWatchLater: userPlaylists.isWatchLater,
			itemCount: sql<number>`(select count(*) from ${userPlaylistItems} where ${userPlaylistItems.playlistId} = ${outer(userPlaylists.id)})`,
			thumbYtId: sql<string | null>`null`,
			thumbVideoId: sql<number | null>`null`
		})
		.from(userPlaylists)
		.where(
			and(
				sql`lower(${userPlaylists.name}) like lower(${like})`,
				or(eq(userPlaylists.userId, userId), eq(userPlaylists.visibility, 'shared'))
			)
		)
		.limit(6)
		.all();

	return { videos: toCards(rows), channels, playlists };
}

export function suggestTerms(query: string, limit = 10): string[] {
	const fts = toFtsQuery(query);
	if (!fts) return [];
	const rows = db.all(
		sql`select title from videos_fts where videos_fts match ${fts} order by rank limit ${limit * 2}`
	) as { title: string }[];

	const seen = new Set<string>();
	const out: string[] = [];
	for (const row of rows) {
		const term = row.title.trim();
		const key = term.toLowerCase();
		if (!term || seen.has(key)) continue;
		seen.add(key);
		out.push(term);
		if (out.length >= limit) break;
	}
	return out;
}

export function likeStateFor(userId: number, videoId: number) {
	const row = db
		.select({ value: likes.value })
		.from(likes)
		.where(and(eq(likes.userId, userId), eq(likes.videoId, videoId)))
		.get();
	const counts = db
		.select({
			up: sql<number>`sum(case when ${likes.value} = 1 then 1 else 0 end)`,
			down: sql<number>`sum(case when ${likes.value} = -1 then 1 else 0 end)`
		})
		.from(likes)
		.where(eq(likes.videoId, videoId))
		.get();
	return { mine: row?.value ?? 0, up: counts?.up ?? 0, down: counts?.down ?? 0 };
}

export function watchPositionFor(userId: number, videoId: number) {
	const row = db
		.select({ positionS: watchHistory.positionS, completed: watchHistory.completed })
		.from(watchHistory)
		.where(and(eq(watchHistory.userId, userId), eq(watchHistory.videoId, videoId)))
		.get();
	return { positionS: row?.positionS ?? 0, completed: row?.completed ?? false };
}

export function libraryStats() {
	const row = db
		.select({
			total: sql<number>`count(*)`,
			downloaded: sql<number>`coalesce(sum(case when ${videos.status} = 'downloaded' then 1 else 0 end), 0)`,
			expired: sql<number>`coalesce(sum(case when ${videos.status} = 'expired' then 1 else 0 end), 0)`,
			pending: sql<number>`coalesce(sum(case when ${videos.status} in ('pending','queued','downloading') then 1 else 0 end), 0)`,
			bytes: sql<number>`coalesce(sum(${videos.fileSize}), 0)`
		})
		.from(videos)
		.get();
	return row ?? { total: 0, downloaded: 0, expired: 0, pending: 0, bytes: 0 };
}

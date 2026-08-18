export type VideoCardData = {
	id: number;
	ytId: string;
	title: string;
	durationS: number | null;
	uploadDate: string | null;
	viewCount: number | null;
	status: string;
	channelName: string | null;
	channelSlug: string | null;
	channelAvatar: string | null;
	positionS: number | null;
	completed: boolean;
};

export type SourceSummary = {
	id: number;
	kind: 'channel' | 'playlist';
	slug: string;
	handle: string | null;
	title: string;
	avatarUrl: string | null;
	videoCount?: number;
	followed?: boolean;
};

export type Shelf = {
	title: string;
	href?: string;
	videos: VideoCardData[];
};

export type PlaylistSummary = {
	id: number;
	name: string;
	visibility: 'private' | 'shared';
	isWatchLater: boolean;
	itemCount: number;
	thumbYtId: string | null;
	thumbVideoId: number | null;
};

export type ChapterData = { title: string; startTime: number; endTime: number };
export type SponsorSegmentData = { category: string; start: number; end: number };

import { spawn } from 'node:child_process';
import { COOKIES_PATH, FFMPEG_DIR, YTDLP_BIN } from './paths';
import { getSettings } from './settings';
import { existsSync } from 'node:fs';

export class YtDlpError extends Error {
	constructor(
		message: string,
		readonly stderr: string,
		readonly code: number | null
	) {
		super(message);
		this.name = 'YtDlpError';
	}
}

export type RunOptions = {
	onStdoutLine?: (line: string) => void;
	onStderrLine?: (line: string) => void;
	signal?: AbortSignal;
	timeoutMs?: number;
};

const STDERR_KEEP = 4000;

export function run(args: string[], opts: RunOptions = {}): Promise<string> {
	return new Promise((resolve, reject) => {
		const child = spawn(YTDLP_BIN, args, { stdio: ['ignore', 'pipe', 'pipe'] });
		let stdout = '';
		let stderr = '';
		let stdoutRest = '';
		let stderrRest = '';
		let timer: NodeJS.Timeout | undefined;

		const onAbort = () => child.kill('SIGTERM');
		opts.signal?.addEventListener('abort', onAbort, { once: true });

		if (opts.timeoutMs) {
			timer = setTimeout(() => {
				child.kill('SIGKILL');
				stderr += `\nyt-dlp timed out after ${opts.timeoutMs}ms`;
			}, opts.timeoutMs);
		}

		child.stdout.setEncoding('utf8');
		child.stdout.on('data', (chunk: string) => {
			stdout += chunk;
			if (!opts.onStdoutLine) return;
			stdoutRest += chunk;
			const lines = stdoutRest.split('\n');
			stdoutRest = lines.pop() ?? '';
			for (const line of lines) opts.onStdoutLine(line);
		});

		child.stderr.setEncoding('utf8');
		child.stderr.on('data', (chunk: string) => {
			stderr = (stderr + chunk).slice(-STDERR_KEEP);
			if (!opts.onStderrLine) return;
			stderrRest += chunk;
			const lines = stderrRest.split('\n');
			stderrRest = lines.pop() ?? '';
			for (const line of lines) opts.onStderrLine(line);
		});

		child.on('error', (err) => {
			clearTimeout(timer);
			opts.signal?.removeEventListener('abort', onAbort);
			reject(
				new YtDlpError(
					err.message.includes('ENOENT')
						? `yt-dlp binary not found (looked for "${YTDLP_BIN}")`
						: err.message,
					stderr,
					null
				)
			);
		});

		child.on('close', (code) => {
			clearTimeout(timer);
			opts.signal?.removeEventListener('abort', onAbort);
			if (stdoutRest && opts.onStdoutLine) opts.onStdoutLine(stdoutRest);
			if (code === 0) resolve(stdout);
			else
				reject(
					new YtDlpError(firstErrorLine(stderr) ?? `yt-dlp exited with ${code}`, stderr, code)
				);
		});
	});
}

function firstErrorLine(stderr: string) {
	const line = stderr
		.split('\n')
		.map((l) => l.trim())
		.find((l) => l.startsWith('ERROR:'));
	return line?.replace(/^ERROR:\s*/, '');
}

function baseArgs() {
	const settings = getSettings();
	const args = [
		'--ignore-config',
		'--no-colors',
		'--no-warnings',
		'--socket-timeout',
		'30',
		'--retries',
		'3',
		// Lets yt-dlp solve YouTube's JS challenges. Node ships in the runtime image, but yt-dlp
		// only uses a runtime it has been told about.
		'--js-runtimes',
		'node'
	];

	const clients = settings.playerClients.trim();
	if (clients) args.push('--extractor-args', `youtube:player_client=${clients}`);

	if (FFMPEG_DIR) args.push('--ffmpeg-location', FFMPEG_DIR);
	if (settings.useCookies && existsSync(COOKIES_PATH)) args.push('--cookies', COOKIES_PATH);
	return args;
}

export type ResolvedSource = {
	kind: 'channel' | 'playlist';
	ytId: string;
	title: string;
	handle: string | null;
	description: string | null;
	url: string;
	avatarUrl: string | null;
	bannerUrl: string | null;
	subscriberCount: number | null;
	videoCount: number | null;
};

/**
 * Accepts a full URL, an @handle, a bare channel id (UC…) or a playlist id (PL…/UU…).
 * Channel inputs are normalised to the /videos tab so a sync never walks shorts and streams.
 */
export function normalizeSourceInput(input: string): { url: string; kind: 'channel' | 'playlist' } {
	const raw = input.trim();
	if (!raw) throw new Error('Enter a channel or playlist URL.');

	if (/^@[\w.-]+$/.test(raw))
		return { url: `https://www.youtube.com/${raw}/videos`, kind: 'channel' };
	if (/^UC[\w-]{22}$/.test(raw))
		return { url: `https://www.youtube.com/channel/${raw}/videos`, kind: 'channel' };
	if (/^(PL|UU|OLAK|RD|FL)[\w-]{10,}$/.test(raw))
		return { url: `https://www.youtube.com/playlist?list=${raw}`, kind: 'playlist' };

	let parsed: URL;
	try {
		parsed = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
	} catch {
		throw new Error('That does not look like a YouTube URL, @handle or channel id.');
	}
	if (!/(^|\.)(youtube\.com|youtu\.be)$/.test(parsed.hostname)) {
		throw new Error('Only youtube.com and youtu.be sources are supported.');
	}

	const list = parsed.searchParams.get('list');
	if (list) return { url: `https://www.youtube.com/playlist?list=${list}`, kind: 'playlist' };

	const segments = parsed.pathname.split('/').filter(Boolean);
	const tabs = ['videos', 'shorts', 'streams', 'featured', 'playlists', 'community', 'about'];
	const withoutTab = segments.filter((s) => !tabs.includes(s));
	const head = withoutTab[0] ?? '';

	if (head.startsWith('@') || head === 'channel' || head === 'c' || head === 'user') {
		return { url: `https://www.youtube.com/${withoutTab.join('/')}/videos`, kind: 'channel' };
	}
	throw new Error('Paste a channel URL (youtube.com/@name) or a playlist URL.');
}

export async function resolveSource(input: string, signal?: AbortSignal): Promise<ResolvedSource> {
	const { url, kind } = normalizeSourceInput(input);
	const raw = await run(
		[...baseArgs(), '--dump-single-json', '--flat-playlist', '--playlist-items', '0', url],
		{ signal, timeoutMs: 90_000 }
	);
	const info = JSON.parse(raw.trim().split('\n').pop() ?? '{}');

	const ytId: string | undefined =
		kind === 'channel' ? (info.channel_id ?? info.uploader_id ?? info.id) : info.id;
	if (!ytId) throw new Error('Could not read an id for that source.');

	return {
		kind,
		ytId,
		title: info.channel ?? info.uploader ?? info.title ?? ytId,
		handle: normalizeHandle(info.uploader_id ?? info.channel_handle ?? null),
		description: info.description ?? null,
		url,
		avatarUrl: pickThumb(info.thumbnails, ['avatar_uncropped', 'avatar'], true),
		bannerUrl: pickThumb(info.thumbnails, ['banner_uncropped', 'banner']),
		subscriberCount: info.channel_follower_count ?? null,
		videoCount: info.playlist_count ?? null
	};
}

function normalizeHandle(handle: string | null) {
	if (!handle) return null;
	return handle.startsWith('@') ? handle : `@${handle}`;
}

type Thumb = { url?: unknown; id?: unknown; width?: unknown };

/**
 * Channel pages label their thumbnails ("avatar", "banner"), but search results ship an
 * unlabelled list, so fall back to the widest entry. YouTube also returns protocol-relative
 * urls that have to be absolute before a browser will load them.
 */
function pickThumb(
	thumbnails: unknown,
	preferredIds: string[],
	fallbackToWidest = false
): string | null {
	if (!Array.isArray(thumbnails)) return null;
	const entries = thumbnails as Thumb[];

	for (const id of preferredIds) {
		const hit = entries.find((t) => typeof t.id === 'string' && t.id.startsWith(id));
		if (typeof hit?.url === 'string') return absoluteUrl(hit.url);
	}

	if (!fallbackToWidest) return null;

	const widest = entries
		.filter((t) => typeof t.url === 'string')
		.reduce<Thumb | null>((best, next) => {
			const bestWidth = typeof best?.width === 'number' ? best.width : -1;
			const nextWidth = typeof next.width === 'number' ? next.width : 0;
			return nextWidth >= bestWidth ? next : best;
		}, null);

	return typeof widest?.url === 'string' ? absoluteUrl(widest.url) : null;
}

function absoluteUrl(url: string) {
	return url.startsWith('//') ? `https:${url}` : url;
}

export type FlatEntry = { ytId: string; title: string; durationS: number | null };

export async function listEntries(
	url: string,
	start: number,
	end: number,
	signal?: AbortSignal
): Promise<FlatEntry[]> {
	const raw = await run(
		[
			...baseArgs(),
			'--dump-single-json',
			'--flat-playlist',
			'--playlist-start',
			String(start),
			'--playlist-end',
			String(end),
			url
		],
		{ signal, timeoutMs: 180_000 }
	);
	const info = JSON.parse(raw.trim().split('\n').pop() ?? '{}');
	const entries: unknown[] = Array.isArray(info.entries) ? info.entries : [];
	return entries
		.filter(
			(e): e is Record<string, unknown> => !!e && typeof (e as { id?: string }).id === 'string'
		)
		.map((e) => ({
			ytId: e.id as string,
			title: (e.title as string) ?? '',
			durationS: typeof e.duration === 'number' ? Math.round(e.duration) : null
		}));
}

export type VideoMeta = {
	ytId: string;
	ytChannelId: string | null;
	channelName: string | null;
	title: string;
	description: string | null;
	durationS: number | null;
	uploadDate: string | null;
	viewCount: number | null;
	likeCount: number | null;
	thumbnailUrl: string | null;
	chapters: { title: string; startTime: number; endTime: number }[] | null;
	isLive: boolean;
};

export async function fetchVideoMeta(ytId: string, signal?: AbortSignal): Promise<VideoMeta> {
	const raw = await run(
		[
			...baseArgs(),
			'--dump-single-json',
			'--skip-download',
			`https://www.youtube.com/watch?v=${ytId}`
		],
		{ signal, timeoutMs: 120_000 }
	);
	const info = JSON.parse(raw.trim().split('\n').pop() ?? '{}');
	return {
		ytId: info.id ?? ytId,
		ytChannelId: info.channel_id ?? null,
		channelName: info.channel ?? info.uploader ?? null,
		title: info.title ?? ytId,
		description: info.description ?? null,
		durationS: typeof info.duration === 'number' ? Math.round(info.duration) : null,
		uploadDate: normalizeDate(info.upload_date ?? info.release_date),
		viewCount: info.view_count ?? null,
		likeCount: info.like_count ?? null,
		thumbnailUrl: info.thumbnail ?? null,
		chapters: Array.isArray(info.chapters)
			? info.chapters.map((c: Record<string, number | string>) => ({
					title: String(c.title ?? ''),
					startTime: Number(c.start_time ?? 0),
					endTime: Number(c.end_time ?? 0)
				}))
			: null,
		isLive: Boolean(
			info.is_live || info.live_status === 'is_live' || info.live_status === 'is_upcoming'
		)
	};
}

/** yt-dlp reports upload_date as YYYYMMDD; the DB stores ISO dates so they sort as text. */
export function normalizeDate(value: unknown): string | null {
	if (typeof value !== 'string' || !/^\d{8}$/.test(value)) return null;
	return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

export type SearchResult =
	| {
			type: 'video';
			ytId: string;
			title: string;
			channelName: string | null;
			ytChannelId: string | null;
			durationS: number | null;
			viewCount: number | null;
			uploadedText: string | null;
			thumbnailUrl: string | null;
	  }
	| {
			type: 'channel';
			ytId: string;
			title: string;
			handle: string | null;
			subscriberCount: number | null;
			url: string;
			thumbnailUrl: string | null;
	  }
	| {
			type: 'playlist';
			ytId: string;
			title: string;
			channelName: string | null;
			videoCount: number | null;
			url: string;
			thumbnailUrl: string | null;
	  };

const searchCache = new Map<string, { at: number; results: SearchResult[] }>();
const SEARCH_TTL_MS = 5 * 60 * 1000;

/** YouTube's own result-filter tokens, so one query can be run per result type. */
const SEARCH_FILTERS = {
	channel: 'EgIQAg%3D%3D',
	playlist: 'EgIQAw%3D%3D'
} as const;

async function searchOnce(target: string, limit: number, signal?: AbortSignal) {
	const raw = await run(
		[...baseArgs(), '--dump-json', '--flat-playlist', '--playlist-end', String(limit), target],
		{ signal, timeoutMs: 60_000 }
	);

	const results: SearchResult[] = [];
	for (const line of raw.split('\n')) {
		const trimmed = line.trim();
		if (!trimmed.startsWith('{')) continue;
		try {
			const parsed = toSearchResult(JSON.parse(trimmed));
			if (parsed) results.push(parsed);
		} catch {
			continue;
		}
	}
	return results;
}

/**
 * `ytsearch:` only ever returns videos, so channels and playlists are fetched with YouTube's
 * own result filters. Channels come first because subscribing is the point of this tab.
 */
export async function searchYoutube(
	query: string,
	limit = 20,
	signal?: AbortSignal
): Promise<SearchResult[]> {
	const key = `${query}::${limit}`;
	const cached = searchCache.get(key);
	if (cached && Date.now() - cached.at < SEARCH_TTL_MS) return cached.results;

	const encoded = encodeURIComponent(query);
	const [channels, playlists, videos] = await Promise.all([
		searchOnce(
			`https://www.youtube.com/results?search_query=${encoded}&sp=${SEARCH_FILTERS.channel}`,
			5,
			signal
		).catch(() => []),
		searchOnce(
			`https://www.youtube.com/results?search_query=${encoded}&sp=${SEARCH_FILTERS.playlist}`,
			5,
			signal
		).catch(() => []),
		searchOnce(`ytsearch${limit}:${query}`, limit, signal)
	]);

	const results = [
		...channels.filter((result) => result.type === 'channel'),
		...playlists.filter((result) => result.type === 'playlist'),
		...videos
	];

	searchCache.set(key, { at: Date.now(), results });
	return results;
}

type Info = Record<string, unknown>;
const str = (value: unknown) => (typeof value === 'string' && value ? value : null);
const num = (value: unknown) => (typeof value === 'number' ? value : null);

function toSearchResult(info: Info): SearchResult | null {
	const id = str(info.id);
	if (!id) return null;

	const ieKey = str(info.ie_key) ?? str(info._type) ?? '';
	const url = str(info.url);
	const direct = str(info.thumbnail);
	const thumbnailUrl = direct
		? absoluteUrl(direct)
		: pickThumb(info.thumbnails, ['avatar', '0'], true);
	const isChannelish = ieKey === 'YoutubeTab' || ieKey === 'YoutubeChannel' || id.startsWith('UC');
	const isPlaylist = ieKey === 'YoutubePlaylist' || id.startsWith('PL') || !!url?.includes('list=');

	if (isPlaylist) {
		return {
			type: 'playlist',
			ytId: id,
			title: str(info.title) ?? id,
			channelName: str(info.channel) ?? str(info.uploader),
			videoCount: num(info.playlist_count),
			url: url ?? `https://www.youtube.com/playlist?list=${id}`,
			thumbnailUrl
		};
	}

	if (isChannelish) {
		return {
			type: 'channel',
			ytId: id,
			title: str(info.title) ?? str(info.channel) ?? id,
			handle: normalizeHandle(str(info.uploader_id)),
			subscriberCount: num(info.channel_follower_count),
			url: url ?? `https://www.youtube.com/channel/${id}`,
			thumbnailUrl
		};
	}

	return {
		type: 'video',
		ytId: id,
		title: str(info.title) ?? id,
		channelName: str(info.channel) ?? str(info.uploader),
		ytChannelId: str(info.channel_id),
		durationS: num(info.duration) === null ? null : Math.round(num(info.duration) as number),
		viewCount: num(info.view_count),
		uploadedText: null,
		thumbnailUrl: thumbnailUrl ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
	};
}

export const QUALITY_HEIGHTS: Record<string, number> = {
	'2160p': 2160,
	'1440p': 1440,
	'1080p': 1080,
	'720p': 720,
	'480p': 480,
	'360p': 360
};

/**
 * Prefers h264+aac so the merged mp4 plays in every browser, then falls back to
 * whatever fits the height cap rather than failing the download outright.
 */
export function formatSelector(quality: string) {
	if (quality === 'audio') return 'bestaudio/best';
	const height = QUALITY_HEIGHTS[quality] ?? 1080;
	return [
		`bv*[height<=?${height}][vcodec^=avc1]+ba[acodec^=mp4a]`,
		`bv*[height<=?${height}]+ba`,
		`b[height<=?${height}]`,
		'b'
	].join('/');
}

export type DownloadProgress = { pct: number | null; speed: string | null; eta: string | null };

const PROGRESS_PREFIX = 'OPENYT_PROGRESS';

export function parseProgressLine(line: string): DownloadProgress | null {
	if (!line.startsWith(PROGRESS_PREFIX)) return null;
	const [, pct, speed, eta] = line.trim().split('|');
	const numeric = Number.parseFloat((pct ?? '').replace('%', '').trim());
	return {
		pct: Number.isFinite(numeric) ? numeric : null,
		speed: cleanField(speed),
		eta: cleanField(eta)
	};
}

function cleanField(value: string | undefined) {
	const trimmed = value?.trim();
	if (!trimmed || trimmed === 'NA' || trimmed === 'Unknown') return null;
	return trimmed;
}

export type DownloadOptions = {
	ytId: string;
	quality: string;
	outDir: string;
	onProgress?: (progress: DownloadProgress) => void;
	signal?: AbortSignal;
};

export async function downloadVideo(opts: DownloadOptions) {
	const settings = getSettings();
	const audioOnly = opts.quality === 'audio';

	const args = [
		...baseArgs(),
		'-f',
		formatSelector(opts.quality),
		'-o',
		`${opts.outDir}/media.%(ext)s`,
		'--write-info-json',
		'--write-thumbnail',
		'--convert-thumbnails',
		'jpg',
		'--no-playlist',
		'--no-part',
		// Without this yt-dlp reports "has already been downloaded" and skips, so re-downloading
		// an existing file at a higher quality would silently leave the old one in place.
		'--force-overwrites',
		'--newline',
		'--progress',
		'--progress-template',
		`download:${PROGRESS_PREFIX}|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s`
	];

	if (audioOnly) {
		args.push('-x', '--audio-format', 'm4a');
	} else {
		args.push('--merge-output-format', 'mp4');
	}

	if (settings.downloadSubtitles) {
		args.push(
			'--write-subs',
			'--write-auto-subs',
			'--sub-langs',
			settings.subtitleLangs,
			'--convert-subs',
			'vtt'
		);
	}

	if (settings.rateLimitKbps > 0) args.push('-r', `${settings.rateLimitKbps}K`);

	args.push(`https://www.youtube.com/watch?v=${opts.ytId}`);

	await run(args, {
		signal: opts.signal,
		onStdoutLine: (line) => {
			const progress = parseProgressLine(line);
			if (progress && opts.onProgress) opts.onProgress(progress);
		}
	});
}

export async function ytDlpVersion() {
	try {
		const out = await run(['--version'], { timeoutMs: 15_000 });
		return out.trim();
	} catch {
		return null;
	}
}

import { spawn } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { readdir, rm, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { Readable } from 'node:stream';
import { MEDIA_DIR } from './paths';

const MEDIA_EXTENSIONS = ['.mp4', '.mkv', '.webm', '.m4a', '.mp3', '.opus'];

export type DiscoveredFiles = {
	media: string | null;
	thumb: string | null;
	subtitle: string | null;
	infoJson: string | null;
	sizeBytes: number;
};

/** Paths are stored relative to MEDIA_DIR so the volume can be remounted anywhere. */
export function toRelative(absolutePath: string) {
	return relative(MEDIA_DIR, absolutePath);
}

export function toAbsolute(relativePath: string) {
	return join(MEDIA_DIR, relativePath);
}

export async function discoverDownloadedFiles(dir: string): Promise<DiscoveredFiles> {
	const names = await readdir(dir);
	const found: DiscoveredFiles = {
		media: null,
		thumb: null,
		subtitle: null,
		infoJson: null,
		sizeBytes: 0
	};

	for (const name of names) {
		const lower = name.toLowerCase();
		const abs = join(dir, name);
		if (lower.endsWith('.info.json')) found.infoJson = toRelative(abs);
		else if (lower.endsWith('.jpg') || lower.endsWith('.png') || lower.endsWith('.webp'))
			found.thumb = toRelative(abs);
		else if (lower.endsWith('.vtt')) found.subtitle = preferEnglish(found.subtitle, abs);
		else if (MEDIA_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
			found.media = toRelative(abs);
			found.sizeBytes = (await stat(abs)).size;
		}
	}

	return found;
}

function preferEnglish(current: string | null, candidate: string) {
	const rel = toRelative(candidate);
	if (!current) return rel;
	const isEnglish = /\.en([.-][\w-]+)?\.vtt$/i.test(rel);
	return isEnglish ? rel : current;
}

/**
 * The real height of a downloaded file. The requested quality is only a ceiling — YouTube may not
 * offer it, and storing the request made the UI claim 1080p over a 360p file.
 */
export async function probeVideoHeight(absolutePath: string): Promise<number | null> {
	return new Promise((resolve) => {
		const probe = spawn(
			'ffprobe',
			[
				'-v',
				'error',
				'-select_streams',
				'v:0',
				'-show_entries',
				'stream=height',
				'-of',
				'csv=p=0',
				absolutePath
			],
			{ stdio: ['ignore', 'pipe', 'ignore'] }
		);

		let out = '';
		probe.stdout.setEncoding('utf8');
		probe.stdout.on('data', (chunk: string) => (out += chunk));

		// A missing or broken ffprobe must not fail a download that already succeeded.
		probe.on('error', () => resolve(null));
		probe.on('close', () => {
			const height = Number.parseInt(out.trim().split(/\r?\n/)[0] ?? '', 10);
			resolve(Number.isFinite(height) && height > 0 ? height : null);
		});
	});
}

/** Audio-only downloads have no height; everything else gets a `720p`-style label. */
export function resolutionLabel(height: number | null, requestedQuality: string) {
	if (requestedQuality === 'audio') return 'audio';
	return height ? `${height}p` : requestedQuality;
}

export async function removeVideoFiles(mediaRelPath: string) {
	await rm(toAbsolute(mediaRelPath), { force: true });
}

export async function removeVideoDir(dirRelPath: string) {
	await rm(toAbsolute(dirRelPath), { recursive: true, force: true });
}

export const CONTENT_TYPES: Record<string, string> = {
	mp4: 'video/mp4',
	mkv: 'video/x-matroska',
	webm: 'video/webm',
	m4a: 'audio/mp4',
	mp3: 'audio/mpeg',
	opus: 'audio/ogg',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	png: 'image/png',
	webp: 'image/webp',
	vtt: 'text/vtt'
};

export function contentTypeFor(path: string) {
	const ext = path.split('.').pop()?.toLowerCase() ?? '';
	return CONTENT_TYPES[ext] ?? 'application/octet-stream';
}

export type RangeSpec = { start: number; end: number };

export function parseRangeHeader(
	header: string | null,
	size: number
): RangeSpec | 'invalid' | null {
	if (!header) return null;
	const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
	if (!match) return 'invalid';

	const [, rawStart, rawEnd] = match;
	if (rawStart === '' && rawEnd === '') return 'invalid';

	let start: number;
	let end: number;
	if (rawStart === '') {
		const suffixLength = Number(rawEnd);
		if (suffixLength <= 0) return 'invalid';
		start = Math.max(0, size - suffixLength);
		end = size - 1;
	} else {
		start = Number(rawStart);
		end = rawEnd === '' ? size - 1 : Math.min(Number(rawEnd), size - 1);
	}

	if (start >= size || start > end) return 'invalid';
	return { start, end };
}

/** Size and mtime together change whenever a file is re-downloaded at another quality. */
export function fileEtag(size: number, mtimeMs: number) {
	return `"${size.toString(36)}-${Math.floor(mtimeMs).toString(36)}"`;
}

/**
 * Serves a file with byte-range support so the browser can seek without any transcoding.
 *
 * `no-cache` means "revalidate", not "do not store": the client still keeps the bytes and a 304
 * costs one tiny request. A long max-age here meant a video re-downloaded at a higher quality kept
 * playing the stale low-quality copy for a day.
 */
export async function serveFile(absolutePath: string, request: Request): Promise<Response> {
	const info = await stat(absolutePath);
	const contentType = contentTypeFor(absolutePath);
	const etag = fileEtag(info.size, info.mtimeMs);

	const baseHeaders: Record<string, string> = {
		'content-type': contentType,
		'accept-ranges': 'bytes',
		'cache-control': 'private, no-cache',
		etag,
		'last-modified': info.mtime.toUTCString()
	};

	if (request.headers.get('if-none-match') === etag) {
		return new Response(null, { status: 304, headers: baseHeaders });
	}

	const range = parseRangeHeader(request.headers.get('range'), info.size);

	if (range === 'invalid') {
		return new Response(null, {
			status: 416,
			headers: { ...baseHeaders, 'content-range': `bytes */${info.size}` }
		});
	}

	if (request.method === 'HEAD') {
		return new Response(null, {
			status: 200,
			headers: { ...baseHeaders, 'content-length': String(info.size) }
		});
	}

	if (!range) {
		const stream = createReadStream(absolutePath);
		return new Response(Readable.toWeb(stream) as ReadableStream, {
			status: 200,
			headers: { ...baseHeaders, 'content-length': String(info.size) }
		});
	}

	const stream = createReadStream(absolutePath, { start: range.start, end: range.end });
	return new Response(Readable.toWeb(stream) as ReadableStream, {
		status: 206,
		headers: {
			...baseHeaders,
			'content-length': String(range.end - range.start + 1),
			'content-range': `bytes ${range.start}-${range.end}/${info.size}`
		}
	});
}

import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { env } from 'node:process';

export const DATA_DIR = resolve(env.OPENYT_DATA_DIR ?? './data');
export const MEDIA_DIR = join(DATA_DIR, 'media');
export const DB_PATH = join(DATA_DIR, 'open-yt.db');
export const COOKIES_PATH = join(DATA_DIR, 'cookies.txt');
export const YTDLP_BIN = env.YTDLP_BIN ?? 'yt-dlp';
export const FFMPEG_DIR = env.FFMPEG_DIR ?? '';

export function ensureDirs() {
	mkdirSync(DATA_DIR, { recursive: true });
	mkdirSync(MEDIA_DIR, { recursive: true });
}

export function slugify(input: string, fallback = 'unknown') {
	const slug = input
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^\p{Letter}\p{Number}]+/gu, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60);
	return slug || fallback;
}

export function videoDir(channelSlug: string, ytVideoId: string) {
	return join(MEDIA_DIR, channelSlug, ytVideoId);
}

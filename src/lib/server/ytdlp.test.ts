import { describe, expect, it } from 'vitest';
import { formatSelector, normalizeDate, normalizeSourceInput, parseProgressLine } from './ytdlp';

describe('normalizeSourceInput', () => {
	it('accepts a bare @handle', () => {
		expect(normalizeSourceInput('@mkbhd')).toEqual({
			url: 'https://www.youtube.com/@mkbhd/videos',
			kind: 'channel'
		});
	});

	it('accepts a raw channel id', () => {
		expect(normalizeSourceInput('UCBJycsmduvYEL83R_U4JriQ')).toEqual({
			url: 'https://www.youtube.com/channel/UCBJycsmduvYEL83R_U4JriQ/videos',
			kind: 'channel'
		});
	});

	it('normalises any channel tab to /videos', () => {
		for (const input of [
			'https://www.youtube.com/@mkbhd',
			'https://www.youtube.com/@mkbhd/streams',
			'youtube.com/@mkbhd/featured'
		]) {
			expect(normalizeSourceInput(input).url).toBe('https://www.youtube.com/@mkbhd/videos');
		}
	});

	it('extracts a playlist id from any url carrying one', () => {
		expect(normalizeSourceInput('https://www.youtube.com/watch?v=abc&list=PL12345678901')).toEqual({
			url: 'https://www.youtube.com/playlist?list=PL12345678901',
			kind: 'playlist'
		});
	});

	it('handles legacy /c/ and /user/ paths', () => {
		expect(normalizeSourceInput('https://www.youtube.com/c/mkbhd').url).toBe(
			'https://www.youtube.com/c/mkbhd/videos'
		);
		expect(normalizeSourceInput('https://www.youtube.com/user/marquesbrownlee').kind).toBe(
			'channel'
		);
	});

	it('rejects anything that is not YouTube', () => {
		expect(() => normalizeSourceInput('https://vimeo.com/12345')).toThrow(/youtube/i);
		expect(() => normalizeSourceInput('')).toThrow();
		expect(() => normalizeSourceInput('not a url')).toThrow();
		expect(() => normalizeSourceInput('https://www.youtube.com/feed/trending')).toThrow();
	});
});

describe('formatSelector', () => {
	it('prefers h264 + aac inside the height cap', () => {
		const selector = formatSelector('1080p');
		expect(selector.startsWith('bv*[height<=?1080][vcodec^=avc1]+ba[acodec^=mp4a]')).toBe(true);
		expect(selector.split('/')).toHaveLength(4);
	});

	it('caps at the requested height', () => {
		expect(formatSelector('720p')).toContain('height<=?720');
		expect(formatSelector('2160p')).toContain('height<=?2160');
	});

	it('falls back to 1080p for an unknown label', () => {
		expect(formatSelector('nonsense')).toContain('height<=?1080');
	});

	it('selects audio only', () => {
		expect(formatSelector('audio')).toBe('bestaudio/best');
	});
});

describe('parseProgressLine', () => {
	it('parses a progress line', () => {
		expect(parseProgressLine('OPENYT_PROGRESS|  42.5%|   3.20MiB/s|00:31')).toEqual({
			pct: 42.5,
			speed: '3.20MiB/s',
			eta: '00:31'
		});
	});

	it('treats unknown fields as null', () => {
		expect(parseProgressLine('OPENYT_PROGRESS|100.0%|Unknown|NA')).toEqual({
			pct: 100,
			speed: null,
			eta: null
		});
	});

	it('ignores every other line yt-dlp writes', () => {
		expect(parseProgressLine('[download] Destination: media.mp4')).toBeNull();
		expect(parseProgressLine('')).toBeNull();
	});
});

describe('normalizeDate', () => {
	it('converts YYYYMMDD to an ISO date', () => {
		expect(normalizeDate('20260817')).toBe('2026-08-17');
	});

	it('rejects anything else', () => {
		expect(normalizeDate('2026-08-17')).toBeNull();
		expect(normalizeDate(undefined)).toBeNull();
		expect(normalizeDate(20260817)).toBeNull();
	});
});

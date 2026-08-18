import { describe, expect, it } from 'vitest';
import { contentTypeFor, fileEtag, parseRangeHeader, resolutionLabel } from './media';

describe('fileEtag', () => {
	/** Re-downloading at a higher quality must invalidate the cached copy. */
	it('changes when the file changes', () => {
		const before = fileEtag(18081668, 1787000000000);
		expect(fileEtag(64400000, 1787099999000)).not.toBe(before);
		expect(fileEtag(18081668, 1787000000000)).toBe(before);
	});

	it('is a quoted token', () => {
		expect(fileEtag(1, 2)).toMatch(/^"[0-9a-z]+-[0-9a-z]+"$/);
	});
});

describe('resolutionLabel', () => {
	it('reports the measured height, not the request', () => {
		expect(resolutionLabel(1080, '1080p')).toBe('1080p');
		// The bug this exists for: asked for 1080p, got 360p.
		expect(resolutionLabel(360, '1080p')).toBe('360p');
	});

	it('falls back to the requested label when the probe fails', () => {
		expect(resolutionLabel(null, '720p')).toBe('720p');
	});

	it('labels audio-only downloads', () => {
		expect(resolutionLabel(null, 'audio')).toBe('audio');
		expect(resolutionLabel(0, 'audio')).toBe('audio');
	});
});

describe('parseRangeHeader', () => {
	const size = 1000;

	it('returns null when the client sends no range', () => {
		expect(parseRangeHeader(null, size)).toBeNull();
	});

	it('parses a closed range', () => {
		expect(parseRangeHeader('bytes=0-499', size)).toEqual({ start: 0, end: 499 });
	});

	it('parses an open-ended range', () => {
		expect(parseRangeHeader('bytes=500-', size)).toEqual({ start: 500, end: 999 });
	});

	it('parses a suffix range', () => {
		expect(parseRangeHeader('bytes=-200', size)).toEqual({ start: 800, end: 999 });
	});

	it('clamps an end past the file size', () => {
		expect(parseRangeHeader('bytes=900-5000', size)).toEqual({ start: 900, end: 999 });
	});

	it('rejects unsatisfiable and malformed ranges', () => {
		expect(parseRangeHeader('bytes=1000-1500', size)).toBe('invalid');
		expect(parseRangeHeader('bytes=600-500', size)).toBe('invalid');
		expect(parseRangeHeader('bytes=-0', size)).toBe('invalid');
		expect(parseRangeHeader('bytes=', size)).toBe('invalid');
		expect(parseRangeHeader('items=0-10', size)).toBe('invalid');
		expect(parseRangeHeader('bytes=0-10, 20-30', size)).toBe('invalid');
	});
});

describe('contentTypeFor', () => {
	it('maps the formats yt-dlp produces', () => {
		expect(contentTypeFor('media/video.mp4')).toBe('video/mp4');
		expect(contentTypeFor('media/audio.m4a')).toBe('audio/mp4');
		expect(contentTypeFor('media/subs.en.vtt')).toBe('text/vtt');
		expect(contentTypeFor('media/thumb.jpg')).toBe('image/jpeg');
		expect(contentTypeFor('media/thing.unknown')).toBe('application/octet-stream');
	});
});

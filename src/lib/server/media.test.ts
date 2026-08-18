import { describe, expect, it } from 'vitest';
import { contentTypeFor, parseRangeHeader } from './media';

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

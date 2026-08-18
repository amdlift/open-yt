import { describe, expect, it } from 'vitest';
import {
	formatBytes,
	formatCompact,
	formatDuration,
	formatViews,
	timeAgo,
	timecodeToSeconds
} from './format';

describe('formatDuration', () => {
	it('formats minutes and hours the way YouTube does', () => {
		expect(formatDuration(0)).toBe('0:00');
		expect(formatDuration(9)).toBe('0:09');
		expect(formatDuration(62)).toBe('1:02');
		expect(formatDuration(600)).toBe('10:00');
		expect(formatDuration(3661)).toBe('1:01:01');
		expect(formatDuration(36000)).toBe('10:00:00');
	});

	it('returns an empty string for missing durations', () => {
		expect(formatDuration(null)).toBe('');
		expect(formatDuration(undefined)).toBe('');
		expect(formatDuration(Number.NaN)).toBe('');
	});
});

describe('formatCompact', () => {
	it('abbreviates large numbers', () => {
		expect(formatCompact(999)).toBe('999');
		expect(formatCompact(1200)).toBe('1.2K');
		expect(formatCompact(15_000)).toBe('15K');
		expect(formatCompact(1_500_000)).toBe('1.5M');
		expect(formatCompact(2_000_000_000)).toBe('2B');
	});
});

describe('formatViews', () => {
	it('pluralises correctly', () => {
		expect(formatViews(1)).toBe('1 view');
		expect(formatViews(2)).toBe('2 views');
		expect(formatViews(null)).toBe('');
	});
});

describe('timeAgo', () => {
	const now = Date.parse('2026-08-17T12:00:00Z');

	it('describes ISO dates in relative units', () => {
		expect(timeAgo('2026-08-17', now)).toBe('12 hours ago');
		expect(timeAgo('2026-08-16', now)).toBe('1 day ago');
		expect(timeAgo('2026-08-01', now)).toBe('2 weeks ago');
		expect(timeAgo('2026-06-17', now)).toBe('2 months ago');
		expect(timeAgo('2024-08-17', now)).toBe('2 years ago');
	});

	it('accepts unix seconds', () => {
		expect(timeAgo(Math.floor(now / 1000) - 120, now)).toBe('2 minutes ago');
	});

	it('returns an empty string for junk', () => {
		expect(timeAgo(null)).toBe('');
		expect(timeAgo('not-a-date')).toBe('');
	});
});

describe('formatBytes', () => {
	it('scales to sensible units', () => {
		expect(formatBytes(0)).toBe('0 B');
		expect(formatBytes(512)).toBe('512 B');
		expect(formatBytes(1536)).toBe('1.5 KB');
		expect(formatBytes(5 * 1024 ** 3)).toBe('5.0 GB');
	});
});

describe('timecodeToSeconds', () => {
	it('parses description timecodes', () => {
		expect(timecodeToSeconds('1:30')).toBe(90);
		expect(timecodeToSeconds('1:00:00')).toBe(3600);
		expect(timecodeToSeconds('bad')).toBeNull();
	});
});

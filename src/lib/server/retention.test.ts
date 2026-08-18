import { describe, expect, it } from 'vitest';
import { computeExpiresAt, evaluateRetention, retentionLabel, DAY_S } from './retention';

const NOW = Math.floor(Date.parse('2026-08-17T00:00:00Z') / 1000);

function daysAgo(days: number) {
	return new Date((NOW - days * DAY_S) * 1000).toISOString().slice(0, 10);
}

const base = {
	uploadDate: daysAgo(60),
	downloadedAt: NOW - 10 * DAY_S,
	retentionDays: [30] as (number | null)[],
	isLiked: false,
	inPlaylist: false,
	partiallyWatched: false
};

describe('evaluateRetention', () => {
	it('expires a video past its retention window', () => {
		expect(evaluateRetention(base, NOW)).toEqual({
			expire: true,
			reason: 'older than 30 days'
		});
	});

	it('keeps a video still inside the window', () => {
		const verdict = evaluateRetention({ ...base, uploadDate: daysAgo(10) }, NOW);
		expect(verdict).toEqual({ expire: false, reason: 'within retention' });
	});

	it('treats a null retention as keep forever', () => {
		expect(evaluateRetention({ ...base, retentionDays: [null] }, NOW).expire).toBe(false);
		expect(evaluateRetention({ ...base, retentionDays: [30, null] }, NOW).reason).toBe(
			'kept forever'
		);
	});

	it('honours the most generous of several sources', () => {
		expect(evaluateRetention({ ...base, retentionDays: [30, 90] }, NOW)).toEqual({
			expire: false,
			reason: 'within retention'
		});
	});

	it('exempts liked videos', () => {
		expect(evaluateRetention({ ...base, isLiked: true }, NOW)).toEqual({
			expire: false,
			reason: 'liked'
		});
	});

	it('exempts videos saved in a playlist', () => {
		expect(evaluateRetention({ ...base, inPlaylist: true }, NOW)).toEqual({
			expire: false,
			reason: 'in a playlist'
		});
	});

	it('exempts partially watched videos', () => {
		expect(evaluateRetention({ ...base, partiallyWatched: true }, NOW)).toEqual({
			expire: false,
			reason: 'partially watched'
		});
	});

	it('falls back to the download date when the upload date is unknown', () => {
		const stale = { ...base, uploadDate: null, downloadedAt: NOW - 45 * DAY_S };
		expect(evaluateRetention(stale, NOW).expire).toBe(true);

		const fresh = { ...base, uploadDate: null, downloadedAt: NOW - 5 * DAY_S };
		expect(evaluateRetention(fresh, NOW).expire).toBe(false);
	});

	it('never expires a video whose age cannot be determined', () => {
		const unknown = { ...base, uploadDate: null, downloadedAt: null };
		expect(evaluateRetention(unknown, NOW)).toEqual({ expire: false, reason: 'unknown age' });
	});

	it('keeps videos that belong to no source', () => {
		expect(evaluateRetention({ ...base, retentionDays: [] }, NOW)).toEqual({
			expire: false,
			reason: 'no source'
		});
	});
});

describe('computeExpiresAt', () => {
	it('returns the upload date plus the retention window', () => {
		expect(computeExpiresAt('2026-08-01', 30)).toBe(
			Math.floor(Date.parse('2026-08-01T00:00:00Z') / 1000) + 30 * DAY_S
		);
	});

	it('returns null when retention or the upload date is missing', () => {
		expect(computeExpiresAt('2026-08-01', null)).toBeNull();
		expect(computeExpiresAt('2026-08-01', 0)).toBeNull();
		expect(computeExpiresAt(null, 30)).toBeNull();
	});
});

describe('retentionLabel', () => {
	it('describes common windows in human units', () => {
		expect(retentionLabel(null)).toBe('Keep forever');
		expect(retentionLabel(0)).toBe('Keep forever');
		expect(retentionLabel(1)).toBe('1 day');
		expect(retentionLabel(7)).toBe('1 week');
		expect(retentionLabel(14)).toBe('2 weeks');
		expect(retentionLabel(30)).toBe('1 month');
		expect(retentionLabel(90)).toBe('3 months');
		expect(retentionLabel(365)).toBe('1 year');
		expect(retentionLabel(45)).toBe('45 days');
	});
});

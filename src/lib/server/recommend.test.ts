import { describe, expect, it } from 'vitest';
import { scoreCandidates, seededJitter, spreadByChannel } from './recommend';
import type { FeedCandidate } from './queries';

const NOW = Math.floor(Date.parse('2026-08-17T00:00:00Z') / 1000);

function candidate(overrides: Partial<FeedCandidate> & { id: number }): FeedCandidate {
	return {
		ytId: `yt${overrides.id}`,
		title: `Video ${overrides.id}`,
		durationS: 600,
		uploadDate: '2026-08-10',
		viewCount: 1000,
		status: 'downloaded',
		channelName: 'Channel',
		channelSlug: 'channel',
		channelAvatar: null,
		positionS: null,
		completed: false,
		ytChannelId: 'UCa',
		uploadedS: NOW - 7 * 86400,
		...overrides
	};
}

describe('seededJitter', () => {
	it('is deterministic for the same seed', () => {
		expect(seededJitter('2026-08-17:1:42')).toBe(seededJitter('2026-08-17:1:42'));
	});

	it('differs across seeds and stays in [0, 1)', () => {
		const values = ['a', 'b', 'c', 'd', 'e'].map(seededJitter);
		expect(new Set(values).size).toBeGreaterThan(1);
		for (const value of values) {
			expect(value).toBeGreaterThanOrEqual(0);
			expect(value).toBeLessThan(1);
		}
	});
});

describe('scoreCandidates', () => {
	it('ranks a high-affinity channel above an unfamiliar one', () => {
		const items = [
			candidate({ id: 1, ytChannelId: 'UCstranger' }),
			candidate({ id: 2, ytChannelId: 'UCfavourite' })
		];
		const affinity = new Map([['UCfavourite', 10]]);

		const ranked = scoreCandidates(items, affinity, '2026-08-17', 1, NOW);
		expect(ranked[0].id).toBe(2);
	});

	it('ranks recent uploads above old ones from the same channel', () => {
		const items = [
			candidate({ id: 1, uploadedS: NOW - 300 * 86400 }),
			candidate({ id: 2, uploadedS: NOW - 86400 })
		];

		const ranked = scoreCandidates(items, new Map(), '2026-08-17', 1, NOW);
		expect(ranked[0].id).toBe(2);
	});

	it('ranks unwatched above completed when everything else matches', () => {
		const items = [candidate({ id: 1, completed: true }), candidate({ id: 2, completed: false })];

		const ranked = scoreCandidates(items, new Map(), 'fixed-seed', 1, NOW);
		expect(ranked[0].id).toBe(2);
	});

	it('produces the same order for the same day and user', () => {
		const items = [1, 2, 3, 4, 5].map((id) => candidate({ id }));
		const first = scoreCandidates(items, new Map(), '2026-08-17', 7, NOW).map((v) => v.id);
		const second = scoreCandidates(items, new Map(), '2026-08-17', 7, NOW).map((v) => v.id);
		expect(first).toEqual(second);
	});

	it('gives every candidate a score inside the weight envelope', () => {
		const ranked = scoreCandidates([candidate({ id: 1 })], new Map(), 'seed', 1, NOW);
		expect(ranked[0].score).toBeGreaterThan(0);
		expect(ranked[0].score).toBeLessThanOrEqual(1);
	});
});

describe('spreadByChannel', () => {
	it('breaks up long runs from one channel', () => {
		const items = [
			{ ytChannelId: 'A' },
			{ ytChannelId: 'A' },
			{ ytChannelId: 'A' },
			{ ytChannelId: 'A' },
			{ ytChannelId: 'B' }
		];

		const spread = spreadByChannel(items, 2);
		expect(spread.slice(0, 3).map((item) => item.ytChannelId)).toEqual(['A', 'A', 'B']);
	});

	it('keeps every item exactly once', () => {
		const items = Array.from({ length: 20 }, (_, index) => ({
			ytChannelId: index % 3 === 0 ? 'A' : 'B'
		}));
		const spread = spreadByChannel(items, 2);
		expect(spread).toHaveLength(items.length);
	});

	it('leaves an already varied list alone', () => {
		const items = [{ ytChannelId: 'A' }, { ytChannelId: 'B' }, { ytChannelId: 'A' }];
		expect(spreadByChannel(items, 2)).toEqual(items);
	});
});

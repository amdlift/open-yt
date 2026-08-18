import { channelAffinity, feedCandidates, type FeedCandidate } from './queries';

const WEIGHTS = { affinity: 0.45, recency: 0.3, unwatched: 0.15, jitter: 0.1 };
const RECENCY_HALFLIFE_DAYS = 21;

/** Deterministic per (day, user, video) so a reload keeps the same feed order. */
export function seededJitter(seed: string) {
	let hash = 2166136261;
	for (let i = 0; i < seed.length; i++) {
		hash ^= seed.charCodeAt(i);
		hash = Math.imul(hash, 16777619);
	}
	return ((hash >>> 0) % 10000) / 10000;
}

export type ScoredVideo = FeedCandidate & { score: number };

export function scoreCandidates(
	candidates: FeedCandidate[],
	affinity: Map<string, number>,
	seedDay: string,
	userId: number,
	nowS = Math.floor(Date.now() / 1000)
): ScoredVideo[] {
	const maxAffinity = Math.max(1, ...affinity.values());

	return candidates
		.map((video) => {
			const channelScore = video.ytChannelId
				? (affinity.get(video.ytChannelId) ?? 0) / maxAffinity
				: 0;
			const ageDays = video.uploadedS ? Math.max(0, (nowS - video.uploadedS) / 86400) : 365;
			const recency = Math.pow(0.5, ageDays / RECENCY_HALFLIFE_DAYS);
			const unwatched = video.completed ? 0 : video.positionS ? 0.4 : 1;
			const jitter = seededJitter(`${seedDay}:${userId}:${video.id}`);

			const score =
				WEIGHTS.affinity * channelScore +
				WEIGHTS.recency * recency +
				WEIGHTS.unwatched * unwatched +
				WEIGHTS.jitter * jitter;

			return { ...video, score };
		})
		.sort((a, b) => b.score - a.score);
}

/** Keeps one channel from monopolising the top of the grid. */
export function spreadByChannel<T extends { ytChannelId: string | null }>(items: T[], maxRun = 2) {
	const out: T[] = [];
	const held: T[] = [];
	let lastChannel: string | null = null;
	let run = 0;

	for (const item of items) {
		if (item.ytChannelId && item.ytChannelId === lastChannel && run >= maxRun) {
			held.push(item);
			continue;
		}
		if (item.ytChannelId === lastChannel) run += 1;
		else {
			lastChannel = item.ytChannelId;
			run = 1;
		}
		out.push(item);

		const releasable = held.findIndex((candidate) => candidate.ytChannelId !== lastChannel);
		if (releasable !== -1) {
			const [released] = held.splice(releasable, 1);
			out.push(released);
			lastChannel = released.ytChannelId;
			run = 1;
		}
	}

	return [...out, ...held];
}

export function homeFeed(userId: number, limit = 48) {
	const affinity = channelAffinity(userId);
	const seedDay = new Date().toISOString().slice(0, 10);
	const scored = scoreCandidates(feedCandidates(userId), affinity, seedDay, userId);
	return spreadByChannel(scored).slice(0, limit);
}

export function topAffinityChannel(userId: number) {
	const affinity = channelAffinity(userId);
	let best: { ytChannelId: string; weight: number } | null = null;
	for (const [ytChannelId, weight] of affinity) {
		if (!best || weight > best.weight) best = { ytChannelId, weight };
	}
	return best;
}

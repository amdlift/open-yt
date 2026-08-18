export type SponsorSegment = { category: string; start: number; end: number };

const API = 'https://sponsor.ajay.app/api/skipSegments';

export async function fetchSponsorSegments(
	ytId: string,
	categories: string[]
): Promise<SponsorSegment[]> {
	if (categories.length === 0) return [];
	const url = `${API}?videoID=${encodeURIComponent(ytId)}&categories=${encodeURIComponent(JSON.stringify(categories))}`;
	const res = await fetch(url, {
		headers: { 'user-agent': 'open-yt' },
		signal: AbortSignal.timeout(15_000)
	});
	if (res.status === 404) return [];
	if (!res.ok) throw new Error(`SponsorBlock returned ${res.status}`);

	const raw: unknown = await res.json();
	if (!Array.isArray(raw)) return [];

	return raw
		.map((row): SponsorSegment | null => {
			const segment = (row as { segment?: unknown }).segment;
			const category = (row as { category?: unknown }).category;
			if (!Array.isArray(segment) || typeof category !== 'string') return null;
			const [start, end] = segment;
			if (typeof start !== 'number' || typeof end !== 'number' || end <= start) return null;
			return { category, start, end };
		})
		.filter((s): s is SponsorSegment => s !== null)
		.sort((a, b) => a.start - b.start);
}

export { SPONSOR_LABELS } from '$lib/sponsor-labels';

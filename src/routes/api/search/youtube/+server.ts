import { error, json } from '@sveltejs/kit';
import { requireApiUser } from '$lib/server/auth';
import { searchYoutube } from '$lib/server/ytdlp';
import { db } from '$lib/server/db';
import { sources } from '$lib/server/db/schema';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	requireApiUser(locals);

	const query = url.searchParams.get('q')?.trim();
	if (!query) throw error(400, 'Give me something to search for.');

	const limit = Math.min(40, Math.max(5, Number(url.searchParams.get('limit') ?? 20)));

	try {
		const results = await searchYoutube(query, limit);
		const known = new Set(
			db
				.select({ ytId: sources.ytId })
				.from(sources)
				.all()
				.map((r) => r.ytId)
		);

		return json(
			results.map((result) =>
				result.type === 'channel' || result.type === 'playlist'
					? { ...result, alreadyAdded: known.has(result.ytId) }
					: result
			)
		);
	} catch (err) {
		throw error(502, err instanceof Error ? err.message : 'YouTube search failed.');
	}
};

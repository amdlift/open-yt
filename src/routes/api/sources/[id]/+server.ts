import { error, json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { requireApiAdmin } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { sources } from '$lib/server/db/schema';
import {
	purgeOrphanedVideos,
	validateDays,
	validateQuality,
	validateRetention
} from '$lib/server/sources';
import type { RequestHandler } from './$types';

function loadSource(rawId: string) {
	const id = Number(rawId);
	if (!Number.isInteger(id)) throw error(400, 'Bad source id');
	const source = db.select().from(sources).where(eq(sources.id, id)).get();
	if (!source) throw error(404, 'Unknown source');
	return source;
}

export const PATCH: RequestHandler = async ({ locals, params, request }) => {
	requireApiAdmin(locals);
	const source = loadSource(params.id);

	const body = (await request.json()) as {
		quality?: unknown;
		retentionDays?: unknown;
		backfillDays?: unknown;
		enabled?: unknown;
	};

	const patch = {
		quality: 'quality' in body ? validateQuality(body.quality, source.quality) : source.quality,
		retentionDays:
			'retentionDays' in body
				? validateRetention(body.retentionDays, source.retentionDays)
				: source.retentionDays,
		backfillDays:
			'backfillDays' in body
				? validateDays(body.backfillDays, source.backfillDays)
				: source.backfillDays,
		enabled: typeof body.enabled === 'boolean' ? body.enabled : source.enabled
	};

	const updated = db.update(sources).set(patch).where(eq(sources.id, source.id)).returning().get();

	return json(updated);
};

export const DELETE: RequestHandler = async ({ locals, params, url }) => {
	requireApiAdmin(locals);
	const source = loadSource(params.id);

	db.delete(sources).where(eq(sources.id, source.id)).run();

	// Without ?purge=1 the downloaded videos stay so history and playlists keep working.
	const purged = url.searchParams.get('purge') === '1' ? await purgeOrphanedVideos() : 0;

	return json({ ok: true, purged });
};

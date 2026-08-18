import { error, json } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { requireApiAdmin, requireApiUser } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { sourceVideos, sources } from '$lib/server/db/schema';
import { outer } from '$lib/server/db/outer';
import { avatarSrc } from '$lib/server/queries';
import { createSource } from '$lib/server/sources';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals }) => {
	requireApiUser(locals);

	const rows = db
		.select({
			id: sources.id,
			kind: sources.kind,
			slug: sources.slug,
			handle: sources.handle,
			title: sources.title,
			avatarUrl: avatarSrc,
			quality: sources.quality,
			retentionDays: sources.retentionDays,
			backfillDays: sources.backfillDays,
			enabled: sources.enabled,
			lastSyncedAt: sources.lastSyncedAt,
			lastSyncError: sources.lastSyncError,
			videoCount: sql<number>`(select count(*) from ${sourceVideos} where ${sourceVideos.sourceId} = ${outer(sources.id)})`
		})
		.from(sources)
		.orderBy(sources.title)
		.all();

	return json(rows);
};

export const POST: RequestHandler = async ({ locals, request }) => {
	const user = requireApiAdmin(locals);

	const body = (await request.json()) as {
		url?: unknown;
		quality?: unknown;
		retentionDays?: unknown;
		backfillDays?: unknown;
	};

	if (typeof body.url !== 'string' || !body.url.trim()) {
		throw error(400, 'Paste a channel or playlist URL.');
	}

	try {
		const created = await createSource(
			{
				url: body.url,
				quality: body.quality as string | undefined,
				retentionDays: body.retentionDays as number | null | undefined,
				backfillDays: body.backfillDays as number | undefined
			},
			user.id
		);
		return json(created, { status: 201 });
	} catch (err) {
		if (err && typeof err === 'object' && 'status' in err) throw err;
		throw error(422, err instanceof Error ? err.message : 'Could not add that source.');
	}
};

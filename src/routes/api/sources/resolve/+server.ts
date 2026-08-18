import { error, json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { requireApiAdmin } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { sources } from '$lib/server/db/schema';
import { resolveSource } from '$lib/server/ytdlp';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request }) => {
	requireApiAdmin(locals);

	const body = (await request.json()) as { url?: unknown };
	if (typeof body.url !== 'string' || !body.url.trim()) {
		throw error(400, 'Paste a channel or playlist URL.');
	}

	try {
		const resolved = await resolveSource(body.url);
		const existing = db
			.select({ slug: sources.slug })
			.from(sources)
			.where(eq(sources.ytId, resolved.ytId))
			.get();
		return json({ ...resolved, alreadyAdded: existing?.slug ?? null });
	} catch (err) {
		throw error(422, err instanceof Error ? err.message : 'Could not read that source.');
	}
};

import { error } from '@sveltejs/kit';
import { eq, or } from 'drizzle-orm';
import { requireApiUser } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { sources } from '$lib/server/db/schema';
import { serveFile, toAbsolute } from '$lib/server/media';
import type { RequestHandler } from './$types';

/** `id` accepts either the numeric id or the slug so cards can link by slug. */
export const GET: RequestHandler = async ({ locals, params, request, url }) => {
	requireApiUser(locals);

	const numeric = Number(params.id);
	const source = db
		.select({ avatarPath: sources.avatarPath, bannerPath: sources.bannerPath })
		.from(sources)
		.where(
			Number.isInteger(numeric)
				? or(eq(sources.id, numeric), eq(sources.slug, params.id))
				: eq(sources.slug, params.id)
		)
		.get();

	if (!source) throw error(404, 'Unknown source');

	const path = url.searchParams.get('kind') === 'banner' ? source.bannerPath : source.avatarPath;
	if (!path) throw error(404, 'No image stored for this source');

	try {
		return await serveFile(toAbsolute(path), request);
	} catch {
		throw error(404, 'Image file is missing from disk');
	}
};

import { error, json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { requireApiAdmin } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { sources } from '$lib/server/db/schema';
import { enqueueSourceSync } from '$lib/server/jobs';
import { wake } from '$lib/server/queue';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ locals, params }) => {
	requireApiAdmin(locals);

	const id = Number(params.id);
	if (!Number.isInteger(id)) throw error(400, 'Bad source id');

	const source = db
		.select({ id: sources.id, title: sources.title })
		.from(sources)
		.where(eq(sources.id, id))
		.get();
	if (!source) throw error(404, 'Unknown source');

	const jobId = enqueueSourceSync(source, 0);
	wake();

	return json({ queued: jobId !== null, jobId });
};

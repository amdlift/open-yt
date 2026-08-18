import { json } from '@sveltejs/kit';
import { requireApiAdmin } from '$lib/server/auth';
import { enqueueCleanup } from '$lib/server/jobs';
import { wake } from '$lib/server/queue';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ locals }) => {
	requireApiAdmin(locals);

	const jobId = enqueueCleanup(0);
	wake();

	return json({ queued: jobId !== null, jobId });
};

import { json } from '@sveltejs/kit';
import { requireApiAdmin } from '$lib/server/auth';
import { activeJobIds, clearFinishedJobs, listJobs, queueCounts } from '$lib/server/queue';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals }) => {
	requireApiAdmin(locals);
	return json({ jobs: listJobs(), counts: queueCounts(), active: activeJobIds() });
};

export const DELETE: RequestHandler = ({ locals }) => {
	requireApiAdmin(locals);
	clearFinishedJobs();
	return json({ ok: true });
};

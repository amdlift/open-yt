import { error, json } from '@sveltejs/kit';
import { requireApiAdmin } from '$lib/server/auth';
import { cancelJob, retryJob } from '$lib/server/queue';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, params, request }) => {
	requireApiAdmin(locals);

	const id = Number(params.id);
	if (!Number.isInteger(id)) throw error(400, 'Bad job id');

	const body = (await request.json().catch(() => ({}))) as { action?: unknown };

	if (body.action === 'cancel') return json({ ok: cancelJob(id) });
	if (body.action === 'retry') return json({ ok: retryJob(id) });

	throw error(400, 'action must be "cancel" or "retry"');
};

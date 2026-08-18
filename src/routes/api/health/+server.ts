import { json } from '@sveltejs/kit';
import { queueCounts } from '$lib/server/queue';
import { libraryStats } from '$lib/server/queries';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => {
	return json({ status: 'ok', queue: queueCounts(), library: libraryStats() });
};

import { requireAdmin } from '$lib/server/auth';
import { queueCounts } from '$lib/server/queue';
import { libraryStats } from '$lib/server/queries';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => {
	requireAdmin(locals);
	return { queue: queueCounts(), library: libraryStats() };
};

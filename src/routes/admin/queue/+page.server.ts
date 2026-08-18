import { listJobs, queueCounts } from '$lib/server/queue';
import { getSettings } from '$lib/server/settings';
import { ytDlpVersion } from '$lib/server/ytdlp';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	return {
		title: 'Queue — admin',
		jobs: listJobs(),
		counts: queueCounts(),
		maxConcurrent: getSettings().maxConcurrentDownloads,
		ytDlpVersion: await ytDlpVersion()
	};
};

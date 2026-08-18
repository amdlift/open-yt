import { runMigrations } from './db/migrate';
import { registerJobHandlers } from './jobs';
import { startQueue } from './queue';
import { startScheduler } from './scheduler';
import { ytDlpVersion } from './ytdlp';

let booted = false;

export function boot() {
	if (booted) return;
	booted = true;

	runMigrations();
	registerJobHandlers();
	startQueue();
	startScheduler();

	void ytDlpVersion().then((version) => {
		if (version) console.log(`[open-yt] yt-dlp ${version}`);
		else console.warn('[open-yt] yt-dlp was not found on PATH — downloads will fail.');
	});
}

import { and, eq, isNull, lt, or } from 'drizzle-orm';
import { db } from './db';
import { sources } from './db/schema';
import { enqueueCleanup, enqueueSourceSync } from './jobs';
import { getSettings } from './settings';
import { purgeExpiredSessions } from './auth';

const TICK_MS = 60_000;

let timer: NodeJS.Timeout | undefined;
let lastCleanupDay = '';

function tick() {
	try {
		const { syncIntervalMinutes } = getSettings();
		const dueBefore = Math.floor(Date.now() / 1000) - syncIntervalMinutes * 60;

		const due = db
			.select({ id: sources.id, title: sources.title })
			.from(sources)
			.where(
				and(
					eq(sources.enabled, true),
					or(isNull(sources.lastSyncedAt), lt(sources.lastSyncedAt, dueBefore))
				)
			)
			.all();

		for (const source of due) enqueueSourceSync(source);

		const today = new Date().toISOString().slice(0, 10);
		if (today !== lastCleanupDay) {
			lastCleanupDay = today;
			enqueueCleanup();
			purgeExpiredSessions();
		}
	} catch (err) {
		console.error('[scheduler] tick failed', err);
	}
}

export function startScheduler() {
	if (timer) return;
	timer = setInterval(tick, TICK_MS);
	timer.unref();
	setTimeout(tick, 5_000).unref();
}

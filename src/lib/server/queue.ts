import { and, asc, eq, inArray, lte, or, sql } from 'drizzle-orm';
import { db } from './db';
import { jobs } from './db/schema';
import { getSettings } from './settings';

export type JobKind = 'sync_source' | 'download_video' | 'cleanup' | 'refresh_metadata';
export type Job = typeof jobs.$inferSelect;

export type JobContext = {
	job: Job;
	signal: AbortSignal;
	setProgress: (progress: {
		pct?: number | null;
		speed?: string | null;
		eta?: string | null;
	}) => void;
};

type Handler = (ctx: JobContext) => Promise<void>;

const handlers = new Map<JobKind, Handler>();
const running = new Map<number, AbortController>();
const listeners = new Set<() => void>();

let started = false;
let draining = false;
let wakeTimer: NodeJS.Timeout | undefined;

export function registerHandler(kind: JobKind, handler: Handler) {
	handlers.set(kind, handler);
}

export function onQueueChange(listener: () => void) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

function notify() {
	for (const listener of listeners) {
		try {
			listener();
		} catch {
			// a broken SSE listener must not take the queue down
		}
	}
}

export type EnqueueOptions = {
	kind: JobKind;
	payload?: Record<string, unknown>;
	label?: string;
	priority?: number;
	dedupeKey?: string;
	maxAttempts?: number;
	runAfter?: number;
};

/**
 * Enqueues a job. When a dedupeKey is supplied an existing unfinished job with the
 * same key wins, so re-clicking "download" or overlapping syncs cannot pile up.
 */
export function enqueue(options: EnqueueOptions): number | null {
	const dedupeKey = options.dedupeKey ?? null;

	return db.transaction((tx) => {
		if (dedupeKey) {
			const existing = tx
				.select({ id: jobs.id })
				.from(jobs)
				.where(and(eq(jobs.dedupeKey, dedupeKey), inArray(jobs.status, ['queued', 'running'])))
				.get();
			if (existing) return null;

			tx.delete(jobs).where(eq(jobs.dedupeKey, dedupeKey)).run();
		}

		const inserted = tx
			.insert(jobs)
			.values({
				kind: options.kind,
				payload: JSON.stringify(options.payload ?? {}),
				label: options.label,
				priority: options.priority ?? 0,
				dedupeKey,
				maxAttempts: options.maxAttempts ?? 3,
				runAfter: options.runAfter ?? Math.floor(Date.now() / 1000)
			})
			.returning({ id: jobs.id })
			.get();

		return inserted.id;
	});
}

export function cancelJob(id: number) {
	const controller = running.get(id);
	if (controller) {
		controller.abort();
		return true;
	}
	const updated = db
		.update(jobs)
		.set({ status: 'canceled', finishedAt: Math.floor(Date.now() / 1000) })
		.where(and(eq(jobs.id, id), eq(jobs.status, 'queued')))
		.returning({ id: jobs.id })
		.all();
	notify();
	return updated.length > 0;
}

export function retryJob(id: number) {
	const updated = db
		.update(jobs)
		.set({
			status: 'queued',
			attempts: 0,
			error: null,
			progressPct: null,
			speed: null,
			eta: null,
			runAfter: Math.floor(Date.now() / 1000),
			startedAt: null,
			finishedAt: null
		})
		.where(and(eq(jobs.id, id), inArray(jobs.status, ['failed', 'canceled'])))
		.returning({ id: jobs.id })
		.all();
	if (updated.length > 0) wake();
	return updated.length > 0;
}

/**
 * Atomically claims one runnable job. better-sqlite3 runs statements serially inside
 * the process, and the status guard makes the claim safe across restarts too.
 */
function claimNext(): Job | null {
	const nowS = Math.floor(Date.now() / 1000);
	return db.transaction((tx) => {
		const candidate = tx
			.select({ id: jobs.id })
			.from(jobs)
			.where(and(eq(jobs.status, 'queued'), lte(jobs.runAfter, nowS)))
			.orderBy(asc(jobs.priority), asc(jobs.id))
			.limit(1)
			.get();
		if (!candidate) return null;

		const claimed = tx
			.update(jobs)
			.set({
				status: 'running',
				startedAt: nowS,
				attempts: sql`${jobs.attempts} + 1`,
				error: null
			})
			.where(and(eq(jobs.id, candidate.id), eq(jobs.status, 'queued')))
			.returning()
			.get();

		return claimed ?? null;
	});
}

function setProgressFor(id: number) {
	let lastWrite = 0;
	return (progress: { pct?: number | null; speed?: string | null; eta?: string | null }) => {
		const now = Date.now();
		// yt-dlp emits progress many times a second; one write per second is plenty for the UI.
		if (now - lastWrite < 1000) return;
		lastWrite = now;
		db.update(jobs)
			.set({
				progressPct: progress.pct ?? null,
				speed: progress.speed ?? null,
				eta: progress.eta ?? null
			})
			.where(eq(jobs.id, id))
			.run();
		notify();
	};
}

async function runJob(job: Job) {
	const handler = handlers.get(job.kind as JobKind);
	const controller = new AbortController();
	running.set(job.id, controller);
	notify();

	try {
		if (!handler) throw new Error(`No handler registered for job kind "${job.kind}"`);
		await handler({ job, signal: controller.signal, setProgress: setProgressFor(job.id) });
		db.update(jobs)
			.set({
				status: 'done',
				progressPct: 100,
				speed: null,
				eta: null,
				finishedAt: Math.floor(Date.now() / 1000)
			})
			.where(eq(jobs.id, job.id))
			.run();
	} catch (err) {
		const canceled = controller.signal.aborted;
		const message = err instanceof Error ? err.message : String(err);
		const attempts = job.attempts + 1;
		const willRetry = !canceled && attempts < job.maxAttempts;

		db.update(jobs)
			.set({
				status: canceled ? 'canceled' : willRetry ? 'queued' : 'failed',
				error: canceled ? 'Canceled' : message.slice(0, 2000),
				speed: null,
				eta: null,
				runAfter: willRetry
					? Math.floor(Date.now() / 1000) + backoffSeconds(attempts)
					: job.runAfter,
				finishedAt: willRetry ? null : Math.floor(Date.now() / 1000)
			})
			.where(eq(jobs.id, job.id))
			.run();
	} finally {
		running.delete(job.id);
		notify();
	}
}

function backoffSeconds(attempt: number) {
	return Math.min(60 * 15, 30 * 2 ** (attempt - 1));
}

async function drain() {
	if (draining) return;
	draining = true;
	try {
		let guard = 0;
		while (guard++ < 10_000) {
			const limit = Math.max(1, getSettings().maxConcurrentDownloads);
			if (running.size >= limit) break;
			const job = claimNext();
			if (!job) break;
			void runJob(job).then(() => wake());
		}
	} finally {
		draining = false;
	}
}

export function wake() {
	clearTimeout(wakeTimer);
	wakeTimer = setTimeout(() => void drain(), 25);
}

/** Jobs left "running" by a crash or container restart are safe to re-queue on boot. */
export function startQueue() {
	if (started) return;
	started = true;

	db.update(jobs)
		.set({ status: 'queued', progressPct: null, speed: null, eta: null, startedAt: null })
		.where(eq(jobs.status, 'running'))
		.run();

	setInterval(() => wake(), 15_000).unref();
	wake();
}

export function activeJobIds() {
	return [...running.keys()];
}

export function listJobs(limit = 60) {
	return db
		.select()
		.from(jobs)
		.where(
			or(
				inArray(jobs.status, ['queued', 'running', 'failed']),
				sql`${jobs.finishedAt} > ${Math.floor(Date.now() / 1000) - 60 * 60 * 24}`
			)
		)
		.orderBy(
			sql`case ${jobs.status} when 'running' then 0 when 'queued' then 1 when 'failed' then 2 else 3 end`,
			asc(jobs.priority),
			sql`${jobs.id} desc`
		)
		.limit(limit)
		.all();
}

export function queueCounts() {
	const rows = db
		.select({ status: jobs.status, n: sql<number>`count(*)` })
		.from(jobs)
		.groupBy(jobs.status)
		.all();
	const counts = { queued: 0, running: 0, failed: 0, done: 0, canceled: 0 };
	for (const row of rows) counts[row.status] = row.n;
	return counts;
}

export function clearFinishedJobs() {
	db.delete(jobs)
		.where(inArray(jobs.status, ['done', 'canceled', 'failed']))
		.run();
	notify();
}

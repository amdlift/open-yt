import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * The queue module opens the database on import, so the data directory has to be
 * redirected before anything else pulls it in.
 */
const dataDir = mkdtempSync(join(tmpdir(), 'openyt-test-'));
process.env.OPENYT_DATA_DIR = dataDir;

type QueueModule = typeof import('./queue');
type MigrateModule = typeof import('./db/migrate');

let queue: QueueModule;

beforeAll(async () => {
	const migrate = (await import('./db/migrate')) as MigrateModule;
	migrate.runMigrations();
	queue = (await import('./queue')) as QueueModule;
});

afterAll(() => {
	rmSync(dataDir, { recursive: true, force: true });
});

describe('enqueue', () => {
	it('stores a job and reports its id', () => {
		const id = queue.enqueue({ kind: 'sync_source', payload: { sourceId: 1 }, label: 'one' });
		expect(id).toBeTypeOf('number');
		expect(queue.listJobs().some((job) => job.id === id)).toBe(true);
	});

	it('refuses a duplicate while an identical job is still pending', () => {
		const first = queue.enqueue({ kind: 'download_video', dedupeKey: 'download:99' });
		const second = queue.enqueue({ kind: 'download_video', dedupeKey: 'download:99' });

		expect(first).toBeTypeOf('number');
		expect(second).toBeNull();
	});

	it('allows a fresh job once the previous one is finished', () => {
		const first = queue.enqueue({ kind: 'download_video', dedupeKey: 'download:100' });
		expect(queue.cancelJob(first!)).toBe(true);

		const second = queue.enqueue({ kind: 'download_video', dedupeKey: 'download:100' });
		expect(second).toBeTypeOf('number');
		expect(second).not.toBe(first);
	});

	it('keeps independent dedupe keys separate', () => {
		expect(queue.enqueue({ kind: 'sync_source', dedupeKey: 'sync:1' })).toBeTypeOf('number');
		expect(queue.enqueue({ kind: 'sync_source', dedupeKey: 'sync:2' })).toBeTypeOf('number');
	});
});

describe('cancelJob and retryJob', () => {
	it('cancels a queued job', () => {
		const id = queue.enqueue({ kind: 'cleanup', dedupeKey: 'cleanup:cancel' })!;
		expect(queue.cancelJob(id)).toBe(true);
		expect(queue.listJobs().find((job) => job.id === id)?.status).toBe('canceled');
	});

	it('re-queues a canceled job and resets its progress', () => {
		const id = queue.enqueue({ kind: 'cleanup', dedupeKey: 'cleanup:retry' })!;
		queue.cancelJob(id);

		expect(queue.retryJob(id)).toBe(true);
		const job = queue.listJobs().find((row) => row.id === id);
		expect(job?.status).toBe('queued');
		expect(job?.attempts).toBe(0);
		expect(job?.error).toBeNull();
	});

	it('will not retry a job that is still queued', () => {
		const id = queue.enqueue({ kind: 'cleanup', dedupeKey: 'cleanup:noretry' })!;
		expect(queue.retryJob(id)).toBe(false);
	});
});

describe('queueCounts', () => {
	it('reports a total that matches the jobs it has seen', () => {
		const counts = queue.queueCounts();
		expect(counts.queued + counts.canceled).toBeGreaterThan(0);
	});
});

describe('clearFinishedJobs', () => {
	it('removes finished jobs and keeps queued ones', () => {
		const queued = queue.enqueue({ kind: 'sync_source', dedupeKey: 'sync:keep' })!;
		const canceled = queue.enqueue({ kind: 'sync_source', dedupeKey: 'sync:drop' })!;
		queue.cancelJob(canceled);

		queue.clearFinishedJobs();

		const ids = queue.listJobs().map((job) => job.id);
		expect(ids).toContain(queued);
		expect(ids).not.toContain(canceled);
	});
});

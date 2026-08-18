import { requireApiAdmin } from '$lib/server/auth';
import { activeJobIds, listJobs, onQueueChange, queueCounts } from '$lib/server/queue';
import type { RequestHandler } from './$types';

const HEARTBEAT_MS = 20_000;
const MIN_PUSH_INTERVAL_MS = 400;

export const GET: RequestHandler = ({ locals }) => {
	requireApiAdmin(locals);

	const encoder = new TextEncoder();
	let teardown = () => {};

	const stream = new ReadableStream({
		start(controller) {
			let closed = false;
			let lastPush = 0;
			let pending: ReturnType<typeof setTimeout> | undefined;

			const cleanup = () => {
				if (closed) return;
				closed = true;
				clearTimeout(pending);
				clearInterval(heartbeat);
				unsubscribe();
			};

			const push = (chunk: string) => {
				if (closed) return;
				try {
					controller.enqueue(encoder.encode(chunk));
				} catch {
					cleanup();
				}
			};

			const send = () => {
				lastPush = Date.now();
				push(
					`data: ${JSON.stringify({
						jobs: listJobs(),
						counts: queueCounts(),
						active: activeJobIds()
					})}\n\n`
				);
			};

			// Progress writes are chatty; coalesce bursts into one frame.
			const schedule = () => {
				if (closed || pending) return;
				const wait = Math.max(0, MIN_PUSH_INTERVAL_MS - (Date.now() - lastPush));
				pending = setTimeout(() => {
					pending = undefined;
					send();
				}, wait);
			};

			const unsubscribe = onQueueChange(schedule);
			const heartbeat = setInterval(() => push(': ping\n\n'), HEARTBEAT_MS);

			teardown = cleanup;
			send();
		},
		cancel() {
			teardown();
		}
	});

	return new Response(stream, {
		headers: {
			'content-type': 'text/event-stream',
			'cache-control': 'no-cache, no-transform',
			connection: 'keep-alive',
			'x-accel-buffering': 'no'
		}
	});
};

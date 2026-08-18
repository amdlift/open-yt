<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import Icon from '$lib/components/Icon.svelte';
	import { timeAgo } from '$lib/format';
	import { toasts } from '$lib/stores/toasts.svelte';
	import type { PageData } from './$types';

	type Props = { data: PageData };
	const { data }: Props = $props();

	type Job = PageData['jobs'][number];
	type Counts = PageData['counts'];

	let live = $state<{ jobs: Job[]; counts: Counts } | null>(null);
	let connected = $state(false);

	const jobs = $derived(live?.jobs ?? data.jobs);
	const counts = $derived(live?.counts ?? data.counts);

	const KIND_LABELS: Record<string, string> = {
		sync_source: 'Sync',
		download_video: 'Download',
		cleanup: 'Retention sweep',
		refresh_metadata: 'Refresh metadata'
	};

	$effect(() => {
		const source = new EventSource('/api/jobs/stream');

		source.onopen = () => (connected = true);
		source.onmessage = (event) => {
			live = JSON.parse(event.data) as { jobs: Job[]; counts: Counts };
		};
		source.onerror = () => (connected = false);

		return () => source.close();
	});

	async function act(id: number, action: 'cancel' | 'retry') {
		const res = await fetch(`/api/jobs/${id}`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ action })
		});
		if (!res.ok) toasts.push(`Could not ${action} that job.`);
	}

	async function clearFinished() {
		const res = await fetch('/api/jobs', { method: 'DELETE' });
		if (res.ok) await invalidateAll();
		else toasts.push('Could not clear the queue.');
	}

	async function sweepNow() {
		const res = await fetch('/api/cleanup', { method: 'POST' });
		toasts.push(res.ok ? 'Retention sweep queued' : 'Could not queue a sweep.');
	}
</script>

<div class="bar">
	<div class="counts">
		<span class="badge running">{counts.running} running</span>
		<span class="badge">{counts.queued} queued</span>
		<span class="badge failed">{counts.failed} failed</span>
		<span class="badge muted">{counts.done} done</span>
		<span class="live" class:on={connected}>{connected ? 'live' : 'reconnecting…'}</span>
	</div>

	<div class="bar-actions">
		<span class="hint">
			{data.maxConcurrent} concurrent
			{#if data.ytDlpVersion}· yt-dlp {data.ytDlpVersion}{:else}· yt-dlp missing{/if}
		</span>
		<button class="pill" type="button" onclick={sweepNow}>
			<Icon name="trash" size={18} /> Run retention now
		</button>
		<button class="pill" type="button" onclick={clearFinished}>Clear finished</button>
	</div>
</div>

{#if jobs.length === 0}
	<div class="empty">
		<Icon name="queue" size={48} />
		<h2>The queue is empty</h2>
		<p>Jobs appear here when a source is synced or a video is downloaded.</p>
	</div>
{:else}
	<div class="table-scroll">
		<table>
			<thead>
				<tr>
					<th>Job</th>
					<th>Status</th>
					<th class="progress-col">Progress</th>
					<th>When</th>
					<th></th>
				</tr>
			</thead>
			<tbody>
				{#each jobs as job (job.id)}
					<tr class={job.status}>
						<td>
							<div class="label">{job.label ?? KIND_LABELS[job.kind] ?? job.kind}</div>
							<div class="kind">{KIND_LABELS[job.kind] ?? job.kind}</div>
							{#if job.error}<div class="error">{job.error}</div>{/if}
						</td>

						<td>
							<span class="status-pill {job.status}">{job.status}</span>
							{#if job.attempts > 1}<span class="attempts">try {job.attempts}</span>{/if}
						</td>

						<td class="progress-col">
							{#if job.status === 'running'}
								<div class="track">
									<div class="fill" style="width: {job.progressPct ?? 0}%"></div>
								</div>
								<div class="rate">
									{job.progressPct !== null ? `${job.progressPct.toFixed(1)}%` : 'working'}
									{#if job.speed}
										· {job.speed}{/if}
									{#if job.eta}
										· {job.eta}{/if}
								</div>
							{:else if job.status === 'done'}
								<span class="rate">complete</span>
							{:else}
								<span class="rate">—</span>
							{/if}
						</td>

						<td class="when">
							{job.finishedAt
								? timeAgo(job.finishedAt)
								: job.startedAt
									? `started ${timeAgo(job.startedAt)}`
									: timeAgo(job.createdAt)}
						</td>

						<td class="row-actions">
							{#if job.status === 'running' || job.status === 'queued'}
								<button class="pill" type="button" onclick={() => act(job.id, 'cancel')}
									>Cancel</button
								>
							{:else if job.status === 'failed' || job.status === 'canceled'}
								<button class="pill" type="button" onclick={() => act(job.id, 'retry')}
									>Retry</button
								>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 16px;
		justify-content: space-between;
		margin-bottom: 16px;
	}

	.counts {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.badge {
		padding: 4px 10px;
		border-radius: 12px;
		background: var(--chip-bg);
		font-size: 12px;
		font-weight: 500;
	}

	.badge.running {
		background: rgba(62, 166, 255, 0.18);
		color: var(--accent-blue);
	}

	.badge.failed {
		background: rgba(255, 0, 51, 0.14);
		color: #ff6b81;
	}

	.badge.muted {
		color: var(--text-dim);
	}

	.live {
		font-size: 11px;
		color: var(--text-faint);
		text-transform: uppercase;
		letter-spacing: 0.6px;
	}

	.live.on {
		color: #00d400;
	}

	.bar-actions {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.hint {
		font-size: 12px;
		color: var(--text-dim);
	}

	table {
		width: 100%;
		/* Below this the columns become unreadable, so scroll the container instead. */
		min-width: 620px;
		border-collapse: collapse;
		font-size: 13px;
	}

	th {
		text-align: left;
		padding: 8px 12px;
		border-bottom: 1px solid var(--border);
		font-size: 11px;
		font-weight: 500;
		color: var(--text-dim);
		text-transform: uppercase;
		letter-spacing: 0.5px;
	}

	td {
		padding: 12px;
		border-bottom: 1px solid var(--border);
		vertical-align: top;
	}

	.label {
		font-weight: 500;
		max-width: 420px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.kind,
	.when,
	.rate {
		font-size: 12px;
		color: var(--text-dim);
	}

	.error {
		margin-top: 6px;
		max-width: 480px;
		font-size: 11px;
		color: #ff6b81;
		overflow-wrap: anywhere;
	}

	.status-pill {
		display: inline-block;
		padding: 2px 8px;
		border-radius: 10px;
		background: var(--chip-bg);
		font-size: 11px;
		text-transform: uppercase;
		letter-spacing: 0.4px;
	}

	.status-pill.running {
		background: rgba(62, 166, 255, 0.18);
		color: var(--accent-blue);
	}

	.status-pill.failed {
		background: rgba(255, 0, 51, 0.14);
		color: #ff6b81;
	}

	.status-pill.done {
		color: var(--text-dim);
	}

	.attempts {
		margin-left: 6px;
		font-size: 11px;
		color: var(--text-faint);
	}

	.progress-col {
		width: 220px;
	}

	.track {
		height: 4px;
		border-radius: 2px;
		background: var(--border);
		overflow: hidden;
		margin-bottom: 4px;
	}

	.fill {
		height: 100%;
		background: var(--accent-blue);
		transition: width 0.3s;
	}

	.row-actions {
		text-align: right;
		white-space: nowrap;
	}

	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
		padding: 64px 24px;
		text-align: center;
		color: var(--text-dim);
	}

	.empty h2 {
		font-size: 20px;
		color: var(--text);
	}

	.empty p {
		margin: 0;
		font-size: 14px;
	}
</style>

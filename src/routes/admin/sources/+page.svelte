<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import AddSourceDialog from '$lib/components/AddSourceDialog.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { formatBytes, timeAgo } from '$lib/format';
	import { toasts } from '$lib/stores/toasts.svelte';
	import type { PageData } from './$types';

	type Props = { data: PageData };
	const { data }: Props = $props();

	let dialogOpen = $state(false);
	let busy = $state<number | null>(null);
	let confirmDelete = $state<number | null>(null);
	let requeuing = $state(false);

	async function requeueLowQuality() {
		requeuing = true;
		const res = await fetch('/api/videos/requeue-low-quality', { method: 'POST' });
		requeuing = false;

		if (!res.ok) {
			toasts.push('Could not scan the library.');
			return;
		}

		const { queued, scanned } = (await res.json()) as { queued: number; scanned: number };
		toasts.push(
			queued > 0
				? `Re-downloading ${queued} of ${scanned} videos at their source's quality`
				: `All ${scanned} downloaded videos already match their quality setting`
		);
		if (queued > 0) await invalidateAll();
	}

	const RETENTION_CHOICES = [
		['7', '1 week'],
		['14', '2 weeks'],
		['30', '1 month'],
		['90', '3 months'],
		['180', '6 months'],
		['365', '1 year'],
		['forever', 'Keep forever']
	] as const;

	const BACKFILL_CHOICES = [
		['7', 'Last week'],
		['30', 'Last month'],
		['90', 'Last 3 months'],
		['180', 'Last 6 months'],
		['365', 'Last year'],
		['3650', 'Everything']
	] as const;

	/**
	 * A source configured through the API can hold any number of days, and a <select> whose
	 * value matches no option renders blank — so the current value is added as its own option.
	 */
	function withCurrent(choices: readonly (readonly [string, string])[], current: string) {
		return choices.some(([value]) => value === current)
			? choices
			: [...choices, [current, `${current} days`] as const].sort(
					(a, b) => Number(a[0]) - Number(b[0])
				);
	}

	function retentionChoicesFor(retentionDays: number | null) {
		if (retentionDays === null || retentionDays <= 0) return RETENTION_CHOICES;
		return RETENTION_CHOICES.some(([value]) => value === String(retentionDays))
			? RETENTION_CHOICES
			: ([
					...RETENTION_CHOICES.slice(0, -1),
					[String(retentionDays), `${retentionDays} days`],
					RETENTION_CHOICES.at(-1)!
				] as const);
	}

	async function patch(id: number, body: Record<string, unknown>) {
		busy = id;
		const res = await fetch(`/api/sources/${id}`, {
			method: 'PATCH',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
		busy = null;
		if (res.ok) await invalidateAll();
		else toasts.push('Could not save that change.');
	}

	async function sync(id: number) {
		busy = id;
		const res = await fetch(`/api/sources/${id}/sync`, { method: 'POST' });
		busy = null;
		toasts.push(res.ok ? 'Sync queued' : 'Could not queue a sync.');
	}

	async function remove(id: number, purge: boolean) {
		busy = id;
		const res = await fetch(`/api/sources/${id}${purge ? '?purge=1' : ''}`, { method: 'DELETE' });
		busy = null;
		confirmDelete = null;
		if (!res.ok) {
			toasts.push('Could not remove that source.');
			return;
		}
		const body = (await res.json()) as { purged: number };
		toasts.push(purge ? `Removed and deleted ${body.purged} videos` : 'Removed — files kept');
		await invalidateAll();
	}
</script>

<div class="head">
	<p class="lede">
		Each source is checked on a schedule. New uploads inside the backfill window are downloaded at
		the chosen quality and deleted once they pass the retention period.
	</p>
	<div class="head-actions">
		<button class="pill" type="button" onclick={requeueLowQuality} disabled={requeuing}>
			<Icon name="download" size={18} />
			{requeuing ? 'Checking…' : 'Re-download low quality'}
		</button>
		<button class="pill pill--primary" type="button" onclick={() => (dialogOpen = true)}>
			<Icon name="plus" size={20} /> Add source
		</button>
	</div>
</div>

{#if data.sources.length === 0}
	<div class="empty">
		<Icon name="subscriptions" size={48} />
		<h2>No sources yet</h2>
		<p>Add a YouTube channel or playlist to start building your library.</p>
		<button class="pill pill--blue" type="button" onclick={() => (dialogOpen = true)}>
			Add your first channel
		</button>
	</div>
{:else}
	<div class="sources">
		{#each data.sources as source (source.id)}
			<div class="source panel" id="source-{source.id}" class:busy={busy === source.id}>
				<div class="identity">
					<Avatar name={source.title} src={source.avatarUrl} size={48} />
					<div class="identity-text">
						<a class="name" href="/channel/{source.slug}">{source.title}</a>
						<div class="sub">
							{source.kind === 'channel' ? 'Channel' : 'Playlist'}
							{#if source.handle}
								• {source.handle}{/if}
							• {source.downloadedCount}/{source.videoCount} downloaded • {formatBytes(
								source.bytes
							)}
						</div>
						<div class="sub">
							{source.lastSyncedAt ? `Checked ${timeAgo(source.lastSyncedAt)}` : 'Never checked'}
						</div>
					</div>
				</div>

				{#if source.lastSyncError}
					<div class="sync-error">
						<strong>Last sync failed:</strong>
						{source.lastSyncError}
					</div>
				{/if}

				<div class="controls">
					<label class="field">
						Quality
						<select
							value={source.quality}
							onchange={(event) => patch(source.id, { quality: event.currentTarget.value })}
						>
							{#each ['2160p', '1440p', '1080p', '720p', '480p', '360p', 'audio'] as option (option)}
								<option value={option}>{option === 'audio' ? 'Audio only' : option}</option>
							{/each}
						</select>
					</label>

					<label class="field">
						Keep for
						<select
							value={source.retentionDays === null ? 'forever' : String(source.retentionDays)}
							onchange={(event) =>
								patch(source.id, {
									retentionDays:
										event.currentTarget.value === 'forever'
											? null
											: Number(event.currentTarget.value)
								})}
						>
							{#each retentionChoicesFor(source.retentionDays) as [value, label] (value)}
								<option {value}>{label}</option>
							{/each}
						</select>
					</label>

					<label class="field">
						Backfill
						<select
							value={String(source.backfillDays)}
							onchange={(event) =>
								patch(source.id, { backfillDays: Number(event.currentTarget.value) })}
						>
							{#each withCurrent(BACKFILL_CHOICES, String(source.backfillDays)) as [value, label] (value)}
								<option {value}>{label}</option>
							{/each}
						</select>
					</label>

					<div class="actions">
						<label class="check">
							<input
								type="checkbox"
								checked={source.enabled}
								onchange={(event) => patch(source.id, { enabled: event.currentTarget.checked })}
							/>
							Enabled
						</label>

						<button class="pill" type="button" onclick={() => sync(source.id)}>
							<Icon name="refresh" size={18} /> Sync
						</button>

						<button class="pill" type="button" onclick={() => (confirmDelete = source.id)}>
							<Icon name="trash" size={18} /> Remove
						</button>
					</div>
				</div>

				{#if confirmDelete === source.id}
					<div class="confirm">
						<span>Remove <strong>{source.title}</strong>?</span>
						<button class="pill" type="button" onclick={() => remove(source.id, false)}>
							Stop syncing, keep files
						</button>
						<button class="pill" type="button" onclick={() => remove(source.id, true)}>
							Delete everything
						</button>
						<button class="pill" type="button" onclick={() => (confirmDelete = null)}>Cancel</button
						>
					</div>
				{/if}
			</div>
		{/each}
	</div>
{/if}

<AddSourceDialog
	open={dialogOpen}
	defaults={data.sourceDefaults}
	qualities={data.qualities}
	onclose={() => (dialogOpen = false)}
/>

<style>
	.head {
		display: flex;
		align-items: flex-start;
		gap: 24px;
		margin-bottom: 24px;
	}

	.head-actions {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
		flex: none;
	}

	.lede {
		margin: 0;
		flex: 1;
		max-width: 640px;
		font-size: 13px;
		color: var(--text-dim);
		line-height: 19px;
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
		max-width: 420px;
		font-size: 14px;
	}

	.source.busy {
		opacity: 0.6;
		pointer-events: none;
	}

	.identity {
		display: flex;
		gap: 16px;
		align-items: center;
		margin-bottom: 16px;
	}

	.name {
		font-size: 16px;
		font-weight: 500;
	}

	.sub {
		font-size: 12px;
		color: var(--text-dim);
	}

	.sync-error {
		padding: 8px 10px;
		margin-bottom: 12px;
		border-radius: var(--radius-sm);
		background: rgba(255, 0, 51, 0.1);
		color: #ff6b81;
		font-size: 12px;
		overflow-wrap: anywhere;
	}

	.controls {
		display: grid;
		grid-template-columns: repeat(3, minmax(120px, 180px)) 1fr;
		gap: 16px;
		align-items: end;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		justify-content: flex-end;
	}

	.confirm {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-top: 16px;
		padding-top: 16px;
		border-top: 1px solid var(--border);
		font-size: 13px;
	}

	@media (max-width: 900px) {
		.controls {
			grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
		}
		.actions {
			justify-content: flex-start;
		}
	}
</style>

<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import Avatar from './Avatar.svelte';
	import Icon from './Icon.svelte';
	import { formatCompact } from '$lib/format';
	import { toasts } from '$lib/stores/toasts.svelte';

	type Defaults = { quality: string; retentionDays: number | null; backfillDays: number };

	type Props = {
		open: boolean;
		defaults: Defaults;
		qualities: readonly string[];
		initialUrl?: string;
		onclose: () => void;
	};

	const { open, defaults, qualities, initialUrl = '', onclose }: Props = $props();

	type Resolved = {
		kind: 'channel' | 'playlist';
		ytId: string;
		title: string;
		handle: string | null;
		description: string | null;
		avatarUrl: string | null;
		subscriberCount: number | null;
		videoCount: number | null;
		alreadyAdded: string | null;
	};

	let url = $state('');
	let resolved = $state<Resolved | null>(null);
	let checking = $state(false);
	let saving = $state(false);
	let problem = $state<string | null>(null);

	let quality = $state('');
	let retention = $state('');
	let backfill = $state('');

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

	// Opening the dialog always starts from the current defaults, and a url handed in by the
	// YouTube search tab is resolved straight away so the preview is already there.
	$effect(() => {
		if (!open) return;
		reset();
		if (initialUrl) {
			url = initialUrl;
			void check();
		}
	});

	async function check() {
		if (!url.trim()) return;
		checking = true;
		problem = null;
		resolved = null;

		const res = await fetch('/api/sources/resolve', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ url })
		});

		checking = false;
		if (!res.ok) {
			problem = await readError(res);
			return;
		}
		resolved = (await res.json()) as Resolved;
	}

	async function save() {
		saving = true;
		problem = null;

		const res = await fetch('/api/sources', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				url,
				quality,
				retentionDays: retention === 'forever' ? null : Number(retention),
				backfillDays: Number(backfill)
			})
		});

		saving = false;
		if (!res.ok) {
			problem = await readError(res);
			return;
		}

		toasts.push(`Downloading ${resolved?.title ?? 'that source'} in the background`);
		reset();
		onclose();
		await invalidateAll();
	}

	async function readError(res: Response) {
		try {
			const body = (await res.json()) as { message?: string };
			return body.message ?? `Request failed (${res.status})`;
		} catch {
			return `Request failed (${res.status})`;
		}
	}

	function reset() {
		url = '';
		resolved = null;
		problem = null;
		quality = defaults.quality;
		retention = defaults.retentionDays === null ? 'forever' : String(defaults.retentionDays);
		backfill = String(defaults.backfillDays);
	}
</script>

{#if open}
	<div
		class="scrim"
		role="presentation"
		onclick={(event) => event.target === event.currentTarget && onclose()}
	>
		<div class="dialog" role="dialog" aria-modal="true" aria-label="Add a source">
			<header>
				<h2>Add a channel or playlist</h2>
				<button class="icon-btn" type="button" aria-label="Close" onclick={onclose}>
					<Icon name="close" size={24} />
				</button>
			</header>

			<div class="body">
				<label class="field">
					YouTube URL, @handle or playlist link
					<div class="url-row">
						<input
							bind:value={url}
							placeholder="https://www.youtube.com/@mkbhd"
							onkeydown={(event) => event.key === 'Enter' && check()}
						/>
						<button class="pill" type="button" onclick={check} disabled={checking || !url.trim()}>
							{checking ? 'Checking…' : 'Check'}
						</button>
					</div>
				</label>

				{#if problem}<div class="problem">{problem}</div>{/if}

				{#if resolved}
					<div class="preview">
						<Avatar name={resolved.title} src={resolved.avatarUrl} size={56} />
						<div class="preview-text">
							<div class="preview-title">{resolved.title}</div>
							<div class="preview-meta">
								{resolved.kind === 'channel' ? 'Channel' : 'Playlist'}
								{#if resolved.handle}
									• {resolved.handle}{/if}
								{#if resolved.subscriberCount}
									• {formatCompact(resolved.subscriberCount)} subscribers
								{/if}
								{#if resolved.videoCount}
									• {resolved.videoCount} videos{/if}
							</div>
							{#if resolved.alreadyAdded}
								<a class="preview-warn" href="/channel/{resolved.alreadyAdded}">
									Already in your library — open it
								</a>
							{/if}
						</div>
					</div>

					<div class="options">
						<label class="field">
							Quality
							<select bind:value={quality}>
								{#each qualities as option (option)}
									<option value={option}>{option === 'audio' ? 'Audio only' : option}</option>
								{/each}
							</select>
						</label>

						<label class="field">
							Keep videos for
							<select bind:value={retention}>
								{#each RETENTION_CHOICES as [value, label] (value)}
									<option {value}>{label}</option>
								{/each}
							</select>
						</label>

						<label class="field">
							Download videos from
							<select bind:value={backfill}>
								{#each BACKFILL_CHOICES as [value, label] (value)}
									<option {value}>{label}</option>
								{/each}
							</select>
						</label>
					</div>

					<p class="note">
						open-yt downloads uploads from the chosen window and deletes each file once it is older
						than the retention period. Liked videos and anything in a playlist are always kept.
					</p>
				{/if}
			</div>

			<footer>
				<button class="pill" type="button" onclick={onclose}>Cancel</button>
				<button
					class="pill pill--primary"
					type="button"
					onclick={save}
					disabled={!resolved || saving || Boolean(resolved?.alreadyAdded)}
				>
					{saving ? 'Adding…' : 'Add and download'}
				</button>
			</footer>
		</div>
	</div>
{/if}

<style>
	.scrim {
		position: fixed;
		inset: 0;
		z-index: 80;
		display: grid;
		place-items: center;
		padding: 24px;
		background: var(--overlay);
	}

	.dialog {
		width: 100%;
		max-width: 560px;
		max-height: 90vh;
		display: flex;
		flex-direction: column;
		border-radius: var(--radius-md);
		background: var(--surface);
		box-shadow: var(--shadow-menu);
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 16px 16px 12px 24px;
		border-bottom: 1px solid var(--border);
	}

	h2 {
		font-size: 18px;
	}

	.body {
		padding: 20px 24px;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 12px;
		color: var(--text-dim);
	}

	.url-row {
		display: flex;
		gap: 8px;
	}

	input,
	select {
		height: 40px;
		padding: 0 10px;
		border: 1px solid var(--input-border);
		border-radius: var(--radius-sm);
		background: var(--input-bg);
		font-size: 14px;
	}

	input {
		flex: 1;
		min-width: 0;
	}

	input:focus,
	select:focus {
		outline: none;
		border-color: var(--accent-blue);
	}

	.problem {
		padding: 10px 12px;
		border-radius: var(--radius-sm);
		background: rgba(255, 0, 51, 0.12);
		color: #ff6b81;
		font-size: 13px;
	}

	.preview {
		display: flex;
		gap: 16px;
		align-items: center;
		padding: 12px;
		border-radius: var(--radius-sm);
		background: var(--bg);
	}

	.preview-title {
		font-size: 16px;
		font-weight: 500;
	}

	.preview-meta {
		font-size: 12px;
		color: var(--text-dim);
	}

	.preview-warn {
		display: inline-block;
		margin-top: 4px;
		font-size: 12px;
		color: var(--accent-blue);
	}

	.options {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		gap: 12px;
	}

	.note {
		margin: 0;
		font-size: 12px;
		color: var(--text-faint);
		line-height: 17px;
	}

	footer {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
		padding: 12px 24px 20px;
	}
</style>

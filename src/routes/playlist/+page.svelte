<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import VideoRow from '$lib/components/VideoRow.svelte';
	import { formatDuration } from '$lib/format';
	import { toasts } from '$lib/stores/toasts.svelte';
	import type { PageData } from './$types';

	type Props = { data: PageData };
	const { data }: Props = $props();

	let renaming = $state(false);
	let draftName = $state('');

	const playable = $derived(data.videos.filter((video) => video.status === 'downloaded'));
	const totalSeconds = $derived(
		data.videos.reduce((total, video) => total + (video.durationS ?? 0), 0)
	);

	async function rename() {
		const name = draftName.trim();
		if (!name || name === data.playlist.name) {
			renaming = false;
			return;
		}

		const res = await fetch(`/api/playlists/${data.playlist.id}`, {
			method: 'PATCH',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ name })
		});
		renaming = false;
		if (res.ok) await invalidateAll();
		else toasts.push('Could not rename that playlist.');
	}

	async function setVisibility(visibility: 'private' | 'shared') {
		const res = await fetch(`/api/playlists/${data.playlist.id}`, {
			method: 'PATCH',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ visibility })
		});
		if (res.ok) await invalidateAll();
		else toasts.push('Could not change visibility.');
	}

	async function remove() {
		const res = await fetch(`/api/playlists/${data.playlist.id}`, { method: 'DELETE' });
		if (res.ok) await goto('/feed/playlists');
		else toasts.push('Could not delete that playlist.');
	}
</script>

<div class="page">
	<aside class="sidebar">
		<div class="cover">
			{#if data.videos[0]}
				<img src="/api/videos/{data.videos[0].id}/thumb" alt="" />
			{:else}
				<div class="placeholder"><Icon name="playlist" size={40} /></div>
			{/if}
		</div>

		{#if renaming}
			<input
				class="rename"
				bind:value={draftName}
				onblur={rename}
				onkeydown={(event) => event.key === 'Enter' && rename()}
			/>
		{:else}
			<h1>{data.playlist.name}</h1>
		{/if}

		<div class="stats">
			{data.videos.length} video{data.videos.length === 1 ? '' : 's'}
			{#if totalSeconds > 0}
				• {formatDuration(totalSeconds)}{/if}
			<br />
			{data.playlist.visibility === 'shared' ? 'Shared with everyone' : 'Private'}
		</div>

		<div class="actions">
			{#if playable.length > 0}
				<a class="pill pill--primary" href="/watch?v={playable[0].ytId}&list={data.playlist.id}">
					<Icon name="play" size={20} /> Play all
				</a>
			{/if}

			{#if data.playlist.mine && !data.playlist.isWatchLater}
				<button
					class="pill"
					type="button"
					onclick={() => {
						draftName = data.playlist.name;
						renaming = true;
					}}
				>
					Rename
				</button>
				<button
					class="pill"
					type="button"
					onclick={() =>
						setVisibility(data.playlist.visibility === 'shared' ? 'private' : 'shared')}
				>
					Make {data.playlist.visibility === 'shared' ? 'private' : 'shared'}
				</button>
				<button class="pill" type="button" onclick={remove}>
					<Icon name="trash" size={18} /> Delete
				</button>
			{/if}
		</div>
	</aside>

	<div class="items">
		{#if data.videos.length === 0}
			<EmptyState
				icon="playlist"
				title="This playlist is empty"
				body="Use the ⋮ menu on any video to add it here."
				actionLabel="Browse home"
				actionHref="/"
			/>
		{:else}
			{#each data.videos as video, index (video.id)}
				<div class="item">
					<span class="index">{index + 1}</span>
					<VideoRow
						{video}
						href="/watch?v={video.ytId}&list={data.playlist.id}"
						canRemoveFrom={data.playlist.mine ? data.playlist.id : null}
					/>
				</div>
			{/each}
		{/if}
	</div>
</div>

<style>
	.page {
		display: grid;
		grid-template-columns: 360px minmax(0, 1fr);
		gap: 24px;
		padding: 24px;
		max-width: 1800px;
	}

	.sidebar {
		position: sticky;
		top: calc(var(--masthead-total) + 24px);
		align-self: start;
		padding: 24px;
		border-radius: var(--radius-lg);
		background: linear-gradient(180deg, var(--surface), var(--bg));
	}

	.cover {
		aspect-ratio: 16 / 9;
		border-radius: var(--radius-md);
		overflow: hidden;
		background: var(--thumb-bg);
		margin-bottom: 16px;
	}

	.cover img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.placeholder {
		display: grid;
		place-items: center;
		height: 100%;
		color: var(--text-dim);
	}

	h1 {
		font-size: 24px;
		font-weight: 700;
		margin-bottom: 8px;
	}

	.rename {
		width: 100%;
		height: 40px;
		margin-bottom: 8px;
		padding: 0 8px;
		border: 1px solid var(--input-border);
		border-radius: var(--radius-sm);
		background: var(--input-bg);
		font-size: 18px;
	}

	.stats {
		font-size: 12px;
		color: var(--text-dim);
		line-height: 18px;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 16px;
	}

	.items {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.item {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.item :global(.row-card) {
		flex: 1;
		min-width: 0;
	}

	.index {
		width: 24px;
		flex: none;
		text-align: center;
		font-size: 12px;
		color: var(--text-dim);
	}

	@media (max-width: 1000px) {
		.page {
			grid-template-columns: minmax(0, 1fr);
		}
		.sidebar {
			position: static;
		}
	}

	@media (max-width: 656px) {
		.page {
			padding: 12px;
		}
	}
</style>

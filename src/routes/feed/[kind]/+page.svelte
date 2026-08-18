<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import Avatar from '$lib/components/Avatar.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Shelf from '$lib/components/Shelf.svelte';
	import VideoGrid from '$lib/components/VideoGrid.svelte';
	import VideoRow from '$lib/components/VideoRow.svelte';
	import PlaylistGrid from '$lib/components/PlaylistGrid.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import type { PageData } from './$types';

	type Props = { data: PageData };
	const { data }: Props = $props();

	const listLayout = $derived(data.kind === 'history' || data.kind === 'watch-later');

	async function clearHistory() {
		const res = await fetch('/api/history', {
			method: 'DELETE',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ all: true })
		});
		if (res.ok) await invalidateAll();
		else toasts.push('Could not clear your history.');
	}
</script>

<div class="page">
	<header class="head">
		<h1>{data.heading}</h1>
		{#if data.kind === 'history' && data.videos.length > 0}
			<button class="pill" type="button" onclick={clearHistory}>
				<Icon name="trash" size={18} /> Clear all
			</button>
		{/if}
	</header>

	{#if data.kind === 'you'}
		{#if data.channels.length > 0}
			<section class="channels">
				<h2>Subscriptions</h2>
				<div class="channel-row">
					{#each data.channels as channel (channel.id)}
						<a class="channel-chip" href="/channel/{channel.slug}">
							<Avatar name={channel.title} src={channel.avatarUrl} size={72} />
							<span class="clamp-2">{channel.title}</span>
						</a>
					{/each}
				</div>
			</section>
		{/if}

		{#if data.videos.length > 0}
			<Shelf shelf={{ title: 'History', href: '/feed/history', videos: data.videos }} />
		{/if}

		{#if data.liked.length > 0}
			<Shelf shelf={{ title: 'Liked videos', href: '/feed/liked', videos: data.liked }} />
		{/if}

		{#if data.playlists.length > 0}
			<section>
				<h2>Playlists</h2>
				<PlaylistGrid playlists={data.playlists} />
			</section>
		{/if}

		{#if data.channels.length === 0 && data.videos.length === 0 && data.playlists.length === 0}
			<EmptyState
				icon="person"
				title="Nothing here yet"
				body="Watch something, like it, or save it to a playlist and it will show up here."
				actionLabel="Browse home"
				actionHref="/"
			/>
		{/if}
	{:else if data.kind === 'playlists'}
		{#if data.playlists.length > 0}
			<PlaylistGrid playlists={data.playlists} />
		{:else}
			<EmptyState
				icon="playlist"
				title="No playlists yet"
				body="Use the ⋮ menu on any video to save it into a new playlist."
			/>
		{/if}
	{:else if data.videos.length === 0}
		<EmptyState
			icon={data.kind === 'liked' ? 'like' : data.kind === 'history' ? 'history' : 'subscriptions'}
			title={data.kind === 'subscriptions'
				? 'No videos from your subscriptions yet'
				: data.kind === 'liked'
					? 'You have not liked anything yet'
					: data.kind === 'watch-later'
						? 'Watch later is empty'
						: 'No watch history yet'}
			body="Videos appear here as soon as open-yt finishes downloading them."
			actionLabel="Browse home"
			actionHref="/"
		/>
	{:else if listLayout}
		<div class="list">
			{#each data.videos as video (video.id)}
				<VideoRow {video} size="wide" />
			{/each}
		</div>
	{:else}
		<VideoGrid videos={data.videos} />
	{/if}
</div>

<style>
	.page {
		max-width: 2560px;
		padding: 24px;
	}

	.head {
		display: flex;
		align-items: center;
		gap: 16px;
		margin-bottom: 24px;
	}

	h1 {
		font-size: 24px;
		font-weight: 700;
	}

	h2 {
		font-size: 20px;
		font-weight: 500;
		margin-bottom: 16px;
	}

	section {
		margin-bottom: 32px;
	}

	.channel-row {
		display: flex;
		gap: 16px;
		overflow-x: auto;
		padding-bottom: 8px;
		scrollbar-width: none;
	}

	.channel-row::-webkit-scrollbar {
		display: none;
	}

	.channel-chip {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		width: 108px;
		flex: none;
		text-align: center;
		font-size: 13px;
	}

	.list {
		display: flex;
		flex-direction: column;
		gap: 16px;
		max-width: 1096px;
	}

	@media (max-width: 656px) {
		.page {
			padding: 16px 12px;
		}
	}
</style>

<script lang="ts">
	import Icon from './Icon.svelte';
	import type { PlaylistSummary } from '$lib/types';

	type Props = { playlists: PlaylistSummary[] };
	const { playlists }: Props = $props();
</script>

<div class="grid">
	{#each playlists as playlist (playlist.id)}
		<a class="card" href="/playlist?list={playlist.id}">
			<div class="thumb">
				{#if playlist.thumbVideoId}
					<img src="/api/videos/{playlist.thumbVideoId}/thumb" alt="" loading="lazy" />
				{:else}
					<div class="placeholder"><Icon name="playlist" size={32} /></div>
				{/if}
				<span class="count">
					<Icon name="playlist" size={16} />
					{playlist.itemCount}
				</span>
			</div>

			<div class="title clamp-2">{playlist.name}</div>
			<div class="meta">
				{playlist.isWatchLater
					? 'Watch later'
					: playlist.visibility === 'shared'
						? 'Shared'
						: 'Private'}
				• {playlist.itemCount} video{playlist.itemCount === 1 ? '' : 's'}
			</div>
		</a>
	{/each}
</div>

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
		gap: 24px 16px;
	}

	.thumb {
		position: relative;
		aspect-ratio: 16 / 9;
		border-radius: var(--radius-md);
		overflow: hidden;
		background: var(--thumb-bg);
		margin-bottom: 8px;
	}

	img {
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

	.count {
		position: absolute;
		inset: 0 0 0 auto;
		width: 45%;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		background: rgba(0, 0, 0, 0.7);
		color: #fff;
		font-size: 13px;
		font-weight: 500;
	}

	.title {
		font-size: 14px;
		font-weight: 500;
		line-height: 20px;
	}

	.meta {
		font-size: 12px;
		color: var(--text-dim);
	}
</style>

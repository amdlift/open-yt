<script lang="ts">
	import Avatar from './Avatar.svelte';
	import Thumbnail from './Thumbnail.svelte';
	import VideoMenu from './VideoMenu.svelte';
	import { formatViews, timeAgo } from '$lib/format';
	import type { VideoCardData } from '$lib/types';

	type Props = { video: VideoCardData; showChannelAvatar?: boolean };
	const { video, showChannelAvatar = true }: Props = $props();

	const meta = $derived(
		[formatViews(video.viewCount), timeAgo(video.uploadDate)].filter(Boolean).join(' • ')
	);
</script>

<div class="card">
	<a class="thumb-link" href="/watch?v={video.ytId}" aria-label={video.title}>
		<Thumbnail {video} />
	</a>

	<div class="row">
		{#if showChannelAvatar}
			<a class="avatar-link" href={video.channelSlug ? `/channel/${video.channelSlug}` : '/'}>
				<Avatar name={video.channelName ?? '?'} src={video.channelAvatar} size={36} />
			</a>
		{/if}

		<div class="text">
			<a class="title clamp-2" href="/watch?v={video.ytId}">{video.title}</a>
			{#if video.channelName}
				<a class="channel" href={video.channelSlug ? `/channel/${video.channelSlug}` : '/'}>
					{video.channelName}
				</a>
			{/if}
			{#if meta}<span class="meta">{meta}</span>{/if}
		</div>

		<VideoMenu {video} />
	</div>
</div>

<style>
	.card {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.thumb-link {
		display: block;
	}

	.row {
		display: flex;
		gap: 12px;
		align-items: flex-start;
	}

	.avatar-link {
		flex: none;
		margin-top: 2px;
	}

	.text {
		display: flex;
		flex-direction: column;
		min-width: 0;
		flex: 1;
	}

	.title {
		font-size: 16px;
		font-weight: 500;
		line-height: 22px;
		max-height: 44px;
		margin-bottom: 4px;
	}

	.channel,
	.meta {
		font-size: 14px;
		color: var(--text-dim);
		line-height: 20px;
	}

	.channel {
		width: fit-content;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.channel:hover {
		color: var(--text);
	}
</style>

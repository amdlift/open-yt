<script lang="ts">
	import Thumbnail from './Thumbnail.svelte';
	import VideoMenu from './VideoMenu.svelte';
	import { formatViews, timeAgo } from '$lib/format';
	import type { VideoCardData } from '$lib/types';

	type Props = {
		video: VideoCardData;
		size?: 'compact' | 'wide';
		href?: string;
		active?: boolean;
		canRemoveFrom?: number | null;
	};

	const { video, size = 'compact', href, active = false, canRemoveFrom = null }: Props = $props();

	const target = $derived(href ?? `/watch?v=${video.ytId}`);
	const meta = $derived(
		[formatViews(video.viewCount), timeAgo(video.uploadDate)].filter(Boolean).join(' • ')
	);
</script>

<div class="row-card {size}" class:active>
	<a class="thumb" href={target} aria-label={video.title}>
		<Thumbnail {video} radius={8} />
	</a>

	<div class="text">
		<a class="title clamp-2" href={target}>{video.title}</a>
		{#if video.channelName}
			<a class="channel" href={video.channelSlug ? `/channel/${video.channelSlug}` : '/'}>
				{video.channelName}
			</a>
		{/if}
		{#if meta}<span class="meta">{meta}</span>{/if}
		{#if size === 'wide' && video.status === 'expired'}
			<span class="note">Removed by the retention policy — re-download to watch.</span>
		{/if}
	</div>

	<VideoMenu {video} {canRemoveFrom} />
</div>

<style>
	.row-card {
		display: flex;
		gap: 8px;
		padding: 4px;
		border-radius: var(--radius-md);
	}

	.row-card.active {
		background: var(--surface);
	}

	.thumb {
		flex: none;
		width: 168px;
	}

	.wide .thumb {
		width: 360px;
	}

	.text {
		display: flex;
		flex-direction: column;
		min-width: 0;
		flex: 1;
		padding-top: 2px;
	}

	.title {
		font-size: 14px;
		font-weight: 500;
		line-height: 20px;
		margin-bottom: 4px;
	}

	.wide .title {
		font-size: 18px;
		line-height: 26px;
	}

	.channel,
	.meta,
	.note {
		font-size: 12px;
		color: var(--text-dim);
		line-height: 18px;
	}

	.wide .channel,
	.wide .meta {
		font-size: 14px;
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

	.note {
		margin-top: 6px;
		color: var(--text-faint);
	}

	@media (max-width: 656px) {
		.wide .thumb,
		.thumb {
			width: 160px;
		}
		.wide .title {
			font-size: 15px;
			line-height: 21px;
		}
	}
</style>

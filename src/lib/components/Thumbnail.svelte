<script lang="ts">
	import Icon from './Icon.svelte';
	import { formatDuration } from '$lib/format';
	import type { VideoCardData } from '$lib/types';

	type Props = { video: VideoCardData; radius?: number };
	const { video, radius = 12 }: Props = $props();

	const expired = $derived(video.status === 'expired');
	const pending = $derived(video.status !== 'downloaded' && !expired);
	const watchedPct = $derived(
		video.positionS && video.durationS
			? Math.min(100, (video.positionS / video.durationS) * 100)
			: video.completed
				? 100
				: 0
	);
</script>

<div class="thumb" style="--radius: {radius}px" class:dimmed={expired || pending}>
	<img src="/api/videos/{video.id}/thumb" alt="" loading="lazy" decoding="async" />

	{#if video.durationS}
		<span class="duration">{formatDuration(video.durationS)}</span>
	{/if}

	{#if expired}
		<span class="badge"><Icon name="download" size={16} /> Expired</span>
	{:else if pending}
		<span class="badge">{video.status === 'downloading' ? 'Downloading' : 'Not downloaded'}</span>
	{/if}

	{#if watchedPct > 0}
		<span class="progress"><span class="progress-fill" style="width: {watchedPct}%"></span></span>
	{/if}
</div>

<style>
	.thumb {
		position: relative;
		aspect-ratio: 16 / 9;
		border-radius: var(--radius);
		overflow: hidden;
		background: var(--thumb-bg);
	}

	.thumb.dimmed img {
		opacity: 0.45;
	}

	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.duration {
		position: absolute;
		right: 4px;
		bottom: 4px;
		padding: 1px 4px;
		border-radius: 4px;
		background: rgba(0, 0, 0, 0.8);
		color: #fff;
		font-size: 12px;
		font-weight: 500;
		line-height: 18px;
		letter-spacing: 0.2px;
	}

	.badge {
		position: absolute;
		left: 4px;
		top: 4px;
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 2px 6px;
		border-radius: 4px;
		background: rgba(0, 0, 0, 0.8);
		color: #fff;
		font-size: 12px;
		font-weight: 500;
	}

	.progress {
		position: absolute;
		inset: auto 0 0 0;
		height: 4px;
		background: rgba(255, 255, 255, 0.3);
	}

	.progress-fill {
		display: block;
		height: 100%;
		background: var(--brand);
	}
</style>

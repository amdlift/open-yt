<script lang="ts">
	import VideoCard from './VideoCard.svelte';
	import type { VideoCardData } from '$lib/types';

	type Props = { videos: VideoCardData[]; showChannelAvatar?: boolean };
	const { videos, showChannelAvatar = true }: Props = $props();
</script>

<div class="grid">
	{#each videos as video (video.id)}
		<VideoCard {video} {showChannelAvatar} />
	{/each}
</div>

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
		gap: 40px 16px;
		padding-bottom: 40px;
	}

	@media (max-width: 656px) {
		.grid {
			grid-template-columns: 1fr;
			gap: 24px 0;
		}
	}
</style>

<script lang="ts">
	import ChipBar from '$lib/components/ChipBar.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Shelf from '$lib/components/Shelf.svelte';
	import VideoGrid from '$lib/components/VideoGrid.svelte';
	import type { PageData } from './$types';

	type Props = { data: PageData };
	const { data }: Props = $props();
</script>

<div class="page">
	<ChipBar
		chips={data.chips}
		active={data.chip}
		hrefFor={(chip) => (chip === 'All' ? '/' : `/?chip=${encodeURIComponent(chip)}`)}
	/>

	{#if data.libraryEmpty}
		<EmptyState
			icon="subscriptions"
			title="Your library is empty"
			body={data.isAdmin
				? 'Add a YouTube channel or playlist and open-yt will start downloading it in the background.'
				: 'An administrator has not added any channels yet. Check back once something has been downloaded.'}
			actionLabel={data.isAdmin ? 'Add a channel' : undefined}
			actionHref={data.isAdmin ? '/admin/sources' : undefined}
		/>
	{:else}
		{#each data.shelves as shelf (shelf.title)}
			<Shelf {shelf} />
		{/each}

		{#if data.shelves.length > 0}
			<h2 class="section">Recommended</h2>
		{/if}

		{#if data.feed.length > 0}
			<VideoGrid videos={data.feed} />
		{:else}
			<EmptyState
				icon="film"
				title="Nothing matches that filter"
				body="Try a different chip, or wait for more videos to finish downloading."
			/>
		{/if}
	{/if}
</div>

<style>
	.page {
		padding: 0 24px 24px;
		max-width: 2560px;
	}

	.section {
		font-size: 20px;
		font-weight: 500;
		padding: 4px 0 16px;
	}

	@media (max-width: 656px) {
		.page {
			padding: 0 12px 24px;
		}
	}
</style>

<script lang="ts">
	import Icon from './Icon.svelte';
	import VideoCard from './VideoCard.svelte';
	import type { Shelf } from '$lib/types';

	type Props = { shelf: Shelf };
	const { shelf }: Props = $props();

	let track = $state<HTMLDivElement | null>(null);
	let atStart = $state(true);
	let atEnd = $state(true);

	function syncEdges() {
		if (!track) return;
		atStart = track.scrollLeft <= 4;
		atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
	}

	// A rail that fits its cards is already at both edges, so neither arrow should appear.
	$effect(() => {
		if (!track) return;
		syncEdges();

		const observer = new ResizeObserver(syncEdges);
		observer.observe(track);
		return () => observer.disconnect();
	});

	function scrollBy(direction: 1 | -1) {
		track?.scrollBy({ left: direction * track.clientWidth * 0.85, behavior: 'smooth' });
	}
</script>

<section class="shelf">
	<header>
		{#if shelf.href}
			<a href={shelf.href}><h2>{shelf.title}</h2></a>
		{:else}
			<h2>{shelf.title}</h2>
		{/if}
	</header>

	<div class="rail">
		{#if !atStart}
			<button class="nav prev" type="button" aria-label="Scroll left" onclick={() => scrollBy(-1)}>
				<Icon name="chevron-left" size={24} />
			</button>
		{/if}

		<div class="track" bind:this={track} onscroll={syncEdges}>
			{#each shelf.videos as video (video.id)}
				<div class="cell"><VideoCard {video} /></div>
			{/each}
		</div>

		{#if !atEnd}
			<button class="nav next" type="button" aria-label="Scroll right" onclick={() => scrollBy(1)}>
				<Icon name="chevron-right" size={24} />
			</button>
		{/if}
	</div>
</section>

<style>
	.shelf {
		margin-bottom: 24px;
	}

	header {
		padding: 4px 0 12px;
	}

	h2 {
		font-size: 20px;
		font-weight: 500;
	}

	.rail {
		position: relative;
	}

	.track {
		display: flex;
		gap: 16px;
		overflow-x: auto;
		scroll-snap-type: x proximity;
		scrollbar-width: none;
		padding-bottom: 8px;
	}

	.track::-webkit-scrollbar {
		display: none;
	}

	.cell {
		flex: none;
		width: 300px;
		scroll-snap-align: start;
	}

	.nav {
		position: absolute;
		top: 60px;
		z-index: 5;
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: 50%;
		background: var(--surface);
		box-shadow: var(--shadow-menu);
	}

	.nav:hover {
		background: var(--surface-hover);
	}

	/*
	 * These sit on top of the first and last card's thumbnail, so on a touch screen they eat
	 * taps meant for the video. Touch users swipe the rail instead.
	 */
	@media (hover: none) {
		.nav {
			display: none;
		}
	}

	.prev {
		left: -20px;
	}

	.next {
		right: -20px;
	}

	@media (max-width: 656px) {
		.cell {
			width: 82vw;
		}
		.nav {
			display: none;
		}
	}
</style>

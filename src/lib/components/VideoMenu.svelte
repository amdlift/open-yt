<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import Icon from './Icon.svelte';
	import Menu from './Menu.svelte';
	import { playlists } from '$lib/stores/playlists.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import type { VideoCardData } from '$lib/types';

	type Props = { video: VideoCardData; canRemoveFrom?: number | null };
	const { video, canRemoveFrom = null }: Props = $props();

	let open = $state(false);
	let submenu = $state<'root' | 'save'>('root');

	async function toggle() {
		open = !open;
		submenu = 'root';
		if (open) await playlists.load();
	}

	async function saveTo(playlistId: number, name: string) {
		const inList = playlists.contains(playlistId, video.id);
		const res = await fetch(`/api/playlists/${playlistId}/items`, {
			method: inList ? 'DELETE' : 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ videoId: video.id })
		});
		if (!res.ok) {
			toasts.push('Could not update that playlist.');
			return;
		}
		playlists.toggleLocal(playlistId, video.id, !inList);
		toasts.push(inList ? `Removed from ${name}` : `Saved to ${name}`);
	}

	async function redownload() {
		open = false;
		const res = await fetch(`/api/videos/${video.id}/download`, { method: 'POST' });
		toasts.push(res.ok ? 'Added to the download queue' : 'Could not queue that download.');
		if (res.ok) await invalidateAll();
	}

	async function removeFromPlaylist() {
		if (canRemoveFrom === null) return;
		open = false;
		const res = await fetch(`/api/playlists/${canRemoveFrom}/items`, {
			method: 'DELETE',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ videoId: video.id })
		});
		if (res.ok) await invalidateAll();
		else toasts.push('Could not remove that video.');
	}

	async function clearHistory() {
		open = false;
		const res = await fetch('/api/history', {
			method: 'DELETE',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ videoId: video.id })
		});
		if (res.ok) await invalidateAll();
	}
</script>

<div class="wrap">
	<button
		class="icon-btn dots"
		onclick={toggle}
		aria-label="More actions"
		aria-expanded={open}
		type="button"
	>
		<Icon name="more-vert" size={24} />
	</button>

	<Menu {open} onclose={() => (open = false)} width={280}>
		{#if submenu === 'root'}
			<button class="menu-item" type="button" onclick={() => (submenu = 'save')}>
				<Icon name="save" size={24} /> Save to playlist
			</button>

			<button
				class="menu-item"
				type="button"
				onclick={() => playlists.quickSave(video.id, 'watch')}
			>
				<Icon name="clock" size={24} /> Save to Watch later
			</button>

			{#if video.status === 'expired' || video.status === 'failed' || video.status === 'pending'}
				<button class="menu-item" type="button" onclick={redownload}>
					<Icon name="download" size={24} /> Download again
				</button>
			{/if}

			{#if canRemoveFrom !== null}
				<button class="menu-item" type="button" onclick={removeFromPlaylist}>
					<Icon name="trash" size={24} /> Remove from playlist
				</button>
			{/if}

			{#if video.positionS !== null || video.completed}
				<button class="menu-item" type="button" onclick={clearHistory}>
					<Icon name="close" size={24} /> Remove from history
				</button>
			{/if}
		{:else}
			<div class="menu-label">Save to…</div>
			{#each playlists.all as playlist (playlist.id)}
				<button class="menu-item" type="button" onclick={() => saveTo(playlist.id, playlist.name)}>
					<Icon name={playlists.contains(playlist.id, video.id) ? 'check' : 'plus'} size={20} />
					{playlist.name}
				</button>
			{/each}
			{#if playlists.all.length === 0}
				<div class="menu-label">No playlists yet</div>
			{/if}
			<div class="menu-sep"></div>
			<button class="menu-item" type="button" onclick={() => (submenu = 'root')}>
				<Icon name="chevron-left" size={20} /> Back
			</button>
		{/if}
	</Menu>
</div>

<style>
	.wrap {
		position: relative;
		flex: none;
	}

	.dots {
		width: 24px;
		height: 24px;
		color: var(--text);
	}

	/*
	 * Hiding this until hover costs two taps on a touch device: the first tap resolves the
	 * hover state and only the second activates the card's link. An opacity-0 button also still
	 * hit-tests, so a tap beside the title opened this menu instead of the video. On touch the
	 * button is simply always visible — which is also the only way to reach it there.
	 */
	@media (hover: hover) and (pointer: fine) {
		.dots {
			opacity: 0;
		}

		:global(.card:hover) .dots,
		:global(.row-card:hover) .dots,
		.dots:focus-visible,
		.dots[aria-expanded='true'] {
			opacity: 1;
		}
	}
</style>

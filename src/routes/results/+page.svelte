<script lang="ts">
	import AddSourceDialog from '$lib/components/AddSourceDialog.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import VideoRow from '$lib/components/VideoRow.svelte';
	import { formatCompact, formatDuration } from '$lib/format';
	import type { PageData } from './$types';

	type Props = { data: PageData };
	const { data }: Props = $props();

	type YtResult =
		| {
				type: 'video';
				ytId: string;
				title: string;
				channelName: string | null;
				durationS: number | null;
				viewCount: number | null;
				thumbnailUrl: string | null;
		  }
		| {
				type: 'channel';
				ytId: string;
				title: string;
				handle: string | null;
				subscriberCount: number | null;
				url: string;
				thumbnailUrl: string | null;
				alreadyAdded?: boolean;
		  }
		| {
				type: 'playlist';
				ytId: string;
				title: string;
				channelName: string | null;
				videoCount: number | null;
				url: string;
				thumbnailUrl: string | null;
				alreadyAdded?: boolean;
		  };

	let ytResults = $state<YtResult[]>([]);
	let ytLoading = $state(false);
	let ytError = $state<string | null>(null);
	let ytLoadedFor = $state('');
	let dialogUrl = $state('');
	let dialogOpen = $state(false);

	const total = $derived(
		data.results.videos.length + data.results.channels.length + data.results.playlists.length
	);

	$effect(() => {
		if (data.tab !== 'youtube' || !data.query || ytLoadedFor === data.query) return;
		void loadYoutube(data.query);
	});

	async function loadYoutube(query: string) {
		ytLoading = true;
		ytError = null;
		ytLoadedFor = query;

		const res = await fetch(`/api/search/youtube?q=${encodeURIComponent(query)}`);
		ytLoading = false;

		if (!res.ok) {
			ytError =
				res.status === 502
					? 'YouTube search failed — check that this machine can reach youtube.com.'
					: `Search failed (${res.status})`;
			return;
		}
		ytResults = (await res.json()) as YtResult[];
	}

	function subscribe(url: string) {
		dialogUrl = url;
		dialogOpen = true;
	}

	// Live search results are not in the library, so their images come through our proxy
	// rather than straight from Google.
	function proxied(url: string | null, fallbackYtId?: string) {
		const target =
			url ?? (fallbackYtId ? `https://i.ytimg.com/vi/${fallbackYtId}/hqdefault.jpg` : null);
		return target ? `/api/image?u=${encodeURIComponent(target)}` : null;
	}

	function tabHref(tab: 'library' | 'youtube') {
		const params = new URLSearchParams({ search_query: data.query });
		if (tab === 'youtube') params.set('tab', 'youtube');
		return `/results?${params}`;
	}
</script>

<div class="page">
	<div class="tabs">
		<a class="tab" class:active={data.tab === 'library'} href={tabHref('library')}>
			Library
			{#if data.query}<span class="count">{total}</span>{/if}
		</a>
		<a class="tab" class:active={data.tab === 'youtube'} href={tabHref('youtube')}>YouTube</a>
	</div>

	{#if !data.query}
		<EmptyState
			icon="search"
			title="Search your library"
			body="Find downloaded videos, channels and playlists — or switch to the YouTube tab to add something new."
		/>
	{:else if data.tab === 'library'}
		{#if data.results.channels.length > 0}
			<section class="channels">
				{#each data.results.channels as channel (channel.id)}
					<a class="channel-hit" href="/channel/{channel.slug}">
						<Avatar name={channel.title} src={channel.avatarUrl} size={72} />
						<div>
							<div class="hit-title">{channel.title}</div>
							<div class="hit-meta">
								{channel.handle ?? ''}{channel.handle && channel.videoCount
									? ' • '
									: ''}{channel.videoCount ?? 0} videos
							</div>
						</div>
					</a>
				{/each}
			</section>
		{/if}

		{#if data.results.playlists.length > 0}
			<section class="playlists">
				<h2>Playlists</h2>
				{#each data.results.playlists as playlist (playlist.id)}
					<a class="playlist-hit" href="/playlist?list={playlist.id}">
						<Icon name="playlist" size={24} />
						<span>{playlist.name}</span>
						<span class="hit-meta">{playlist.itemCount} videos</span>
					</a>
				{/each}
			</section>
		{/if}

		{#if data.results.videos.length > 0}
			<section class="videos">
				{#each data.results.videos as video (video.id)}
					<VideoRow {video} size="wide" />
				{/each}
			</section>
		{:else if total === 0}
			<EmptyState
				icon="search"
				title="Nothing in your library matches “{data.query}”"
				body="Try the YouTube tab to find and subscribe to a channel."
				actionLabel="Search YouTube"
				actionHref={tabHref('youtube')}
			/>
		{/if}
	{:else if ytLoading}
		<p class="status">Searching YouTube…</p>
	{:else if ytError}
		<p class="status error">{ytError}</p>
	{:else}
		<section class="yt">
			{#each ytResults as result (result.type + result.ytId)}
				<div class="yt-row">
					{#if result.type === 'channel'}
						<Avatar name={result.title} src={proxied(result.thumbnailUrl)} size={88} />
					{:else if result.type === 'video'}
						<img
							class="yt-thumb"
							src={proxied(result.thumbnailUrl, result.ytId)}
							alt=""
							loading="lazy"
						/>
					{:else if result.thumbnailUrl}
						<img class="yt-thumb" src={proxied(result.thumbnailUrl)} alt="" loading="lazy" />
					{:else}
						<div class="yt-thumb placeholder"><Icon name="playlist" size={32} /></div>
					{/if}

					<div class="yt-text">
						<div class="yt-title">{result.title}</div>
						<div class="hit-meta">
							{#if result.type === 'video'}
								{result.channelName ?? ''}
								{#if result.viewCount}
									• {formatCompact(result.viewCount)} views{/if}
								{#if result.durationS}
									• {formatDuration(result.durationS)}{/if}
							{:else if result.type === 'channel'}
								Channel{result.handle ? ` • ${result.handle}` : ''}
								{#if result.subscriberCount}
									• {formatCompact(result.subscriberCount)} subscribers
								{/if}
							{:else}
								Playlist{result.channelName ? ` • ${result.channelName}` : ''}
								{#if result.videoCount}
									• {result.videoCount} videos{/if}
							{/if}
						</div>
					</div>

					<div class="yt-actions">
						{#if result.type === 'video'}
							<a
								class="pill"
								href="https://www.youtube.com/watch?v={result.ytId}"
								target="_blank"
								rel="noopener noreferrer"
							>
								<Icon name="external" size={18} /> Open
							</a>
						{:else if data.isAdmin}
							<button
								class="pill"
								class:pill--primary={!result.alreadyAdded}
								type="button"
								disabled={result.alreadyAdded}
								onclick={() => subscribe(result.url)}
							>
								{result.alreadyAdded ? 'Added' : 'Subscribe'}
							</button>
						{/if}
					</div>
				</div>
			{/each}

			{#if ytResults.length === 0}
				<EmptyState icon="search" title="No YouTube results" body="Try different words." />
			{/if}
		</section>
	{/if}
</div>

<AddSourceDialog
	open={dialogOpen}
	defaults={data.sourceDefaults}
	qualities={data.qualities}
	initialUrl={dialogUrl}
	onclose={() => (dialogOpen = false)}
/>

<style>
	.page {
		max-width: 1096px;
		margin: 0 auto;
		padding: 16px 24px 48px;
	}

	.tabs {
		display: flex;
		gap: 8px;
		border-bottom: 1px solid var(--border);
		margin-bottom: 16px;
	}

	.tab {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 12px 16px;
		border-bottom: 2px solid transparent;
		font-size: 14px;
		font-weight: 500;
		color: var(--text-dim);
	}

	.tab.active {
		color: var(--text);
		border-bottom-color: var(--text);
	}

	.count {
		padding: 1px 6px;
		border-radius: 10px;
		background: var(--chip-bg);
		font-size: 11px;
	}

	section {
		padding-bottom: 24px;
	}

	.channels {
		border-bottom: 1px solid var(--border);
		margin-bottom: 24px;
	}

	.channel-hit {
		display: flex;
		align-items: center;
		gap: 24px;
		padding: 12px 0;
	}

	.hit-title {
		font-size: 18px;
	}

	.hit-meta {
		font-size: 12px;
		color: var(--text-dim);
	}

	.playlists h2 {
		font-size: 16px;
		margin-bottom: 8px;
	}

	.playlist-hit {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 8px 0;
		font-size: 15px;
	}

	.videos {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.yt {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.yt-row {
		display: flex;
		gap: 16px;
		align-items: center;
	}

	.yt-thumb {
		flex: none;
		width: 246px;
		aspect-ratio: 16 / 9;
		border-radius: var(--radius-sm);
		object-fit: cover;
		background: var(--thumb-bg);
	}

	.yt-thumb.placeholder {
		display: grid;
		place-items: center;
		color: var(--text-dim);
	}

	.yt-text {
		flex: 1;
		min-width: 0;
	}

	.yt-title {
		font-size: 17px;
		margin-bottom: 4px;
	}

	.yt-actions {
		flex: none;
	}

	.status {
		padding: 40px 0;
		color: var(--text-dim);
	}

	.status.error {
		color: #ff6b81;
	}

	@media (max-width: 656px) {
		.page {
			padding: 12px 12px 40px;
		}
		.yt-thumb {
			width: 160px;
		}
	}
</style>

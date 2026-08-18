<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import Avatar from '$lib/components/Avatar.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import VideoGrid from '$lib/components/VideoGrid.svelte';
	import { formatBytes, formatCompact, timeAgo } from '$lib/format';
	import { toasts } from '$lib/stores/toasts.svelte';
	import type { PageData } from './$types';

	type Props = { data: PageData };
	const { data }: Props = $props();

	type Tab = 'videos' | 'playlists' | 'about';

	let tab = $state<Tab>('videos');
	let followOverride = $state<boolean | null>(null);
	let syncing = $state(false);

	const following = $derived(followOverride ?? data.following);

	async function toggleFollow() {
		const next = !following;
		followOverride = next;

		const res = await fetch(`/api/sources/${data.source.id}/follow`, {
			method: next ? 'POST' : 'DELETE'
		});
		if (!res.ok) {
			followOverride = !next;
			toasts.push('Could not update your subscription.');
			return;
		}
		await invalidateAll();
	}

	async function syncNow() {
		syncing = true;
		const res = await fetch(`/api/sources/${data.source.id}/sync`, { method: 'POST' });
		syncing = false;
		toasts.push(res.ok ? 'Checking for new videos…' : 'Could not start a sync.');
	}

	function sortHref(sort: string) {
		return `/channel/${data.source.slug}?sort=${sort}`;
	}
</script>

<div class="channel">
	{#if data.source.bannerUrl}
		<div class="banner"><img src={data.source.bannerUrl} alt="" /></div>
	{/if}

	<header class="head">
		<Avatar name={data.source.title} src={data.source.avatarUrl} size={128} />

		<div class="head-text">
			<h1>{data.source.title}</h1>
			<div class="head-meta">
				{#if data.source.handle}<span class="handle">{data.source.handle}</span>{/if}
				{#if data.source.subscriberCount}
					<span>{formatCompact(data.source.subscriberCount)} subscribers</span>
				{/if}
				<span>{data.stats.total} videos tracked</span>
				<span>{data.stats.downloaded} on disk</span>
				{#if data.stats.bytes > 0}<span>{formatBytes(data.stats.bytes)}</span>{/if}
			</div>

			{#if data.source.description}
				<p class="tagline clamp-1">{data.source.description}</p>
			{/if}

			<div class="head-actions">
				<button class="pill" class:pill--primary={!following} type="button" onclick={toggleFollow}>
					{following ? 'Subscribed' : 'Subscribe'}
				</button>

				<a class="pill" href={data.source.url} target="_blank" rel="noopener noreferrer">
					<Icon name="external" size={18} /> YouTube
				</a>

				{#if data.isAdmin}
					<button class="pill" type="button" onclick={syncNow} disabled={syncing}>
						<Icon name="refresh" size={18} />
						{syncing ? 'Syncing…' : 'Sync now'}
					</button>
					<a class="pill" href="/admin/sources#source-{data.source.id}">
						<Icon name="tune" size={18} /> Settings
					</a>
				{/if}
			</div>
		</div>
	</header>

	<nav class="tabs">
		<button
			class="tab"
			class:active={tab === 'videos'}
			type="button"
			onclick={() => (tab = 'videos')}
		>
			Videos
		</button>
		{#if data.playlists.length > 0}
			<button
				class="tab"
				class:active={tab === 'playlists'}
				type="button"
				onclick={() => (tab = 'playlists')}
			>
				Playlists
			</button>
		{/if}
		<button
			class="tab"
			class:active={tab === 'about'}
			type="button"
			onclick={() => (tab = 'about')}
		>
			About
		</button>
	</nav>

	{#if tab === 'videos'}
		{#if data.source.kind === 'channel'}
			<div class="sorts">
				<a class="sort" class:active={data.sort === 'newest'} href={sortHref('newest')}>Latest</a>
				<a class="sort" class:active={data.sort === 'popular'} href={sortHref('popular')}>Popular</a
				>
				<a class="sort" class:active={data.sort === 'oldest'} href={sortHref('oldest')}>Oldest</a>
			</div>
		{/if}

		{#if data.videos.length > 0}
			<VideoGrid videos={data.videos} showChannelAvatar={false} />
		{:else}
			<EmptyState
				icon="film"
				title="Nothing downloaded yet"
				body="open-yt is still working through this source, or its backfill window contains no videos."
			/>
		{/if}
	{:else if tab === 'playlists'}
		<div class="playlist-grid">
			{#each data.playlists as playlist (playlist.id)}
				<a class="playlist-card" href="/channel/{playlist.slug}">
					<Icon name="playlist" size={24} />
					<div>
						<div class="playlist-title">{playlist.title}</div>
						<div class="playlist-meta">{playlist.videoCount} videos</div>
					</div>
				</a>
			{/each}
		</div>
	{:else}
		<div class="about">
			{#if data.source.description}
				<p class="description">{data.source.description}</p>
			{:else}
				<p class="description muted">This source has no description.</p>
			{/if}

			<dl>
				<div>
					<dt>Type</dt>
					<dd>{data.source.kind === 'channel' ? 'Channel' : 'Playlist'}</dd>
				</div>
				<div>
					<dt>Quality</dt>
					<dd>{data.source.quality}</dd>
				</div>
				<div>
					<dt>Retention</dt>
					<dd>{data.source.retentionLabel}</dd>
				</div>
				<div>
					<dt>Backfill window</dt>
					<dd>{data.source.backfillDays} days</dd>
				</div>
				<div>
					<dt>Last checked</dt>
					<dd>{data.source.lastSyncedAt ? timeAgo(data.source.lastSyncedAt) : 'never'}</dd>
				</div>
				<div>
					<dt>Downloads</dt>
					<dd>{data.source.enabled ? 'Enabled' : 'Paused'}</dd>
				</div>
				<div>
					<dt>Disk usage</dt>
					<dd>{formatBytes(data.stats.bytes)}</dd>
				</div>
			</dl>
		</div>
	{/if}
</div>

<style>
	.channel {
		max-width: 2560px;
		padding: 0 24px 40px;
	}

	.banner {
		margin: 16px 0;
		border-radius: var(--radius-md);
		overflow: hidden;
		aspect-ratio: 6.2 / 1;
		background: var(--surface);
	}

	.banner img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.head {
		display: flex;
		gap: 24px;
		align-items: center;
		padding: 16px 0;
	}

	.head-text {
		min-width: 0;
	}

	h1 {
		font-size: 24px;
		font-weight: 700;
		margin-bottom: 4px;
	}

	.head-meta {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		font-size: 14px;
		color: var(--text-dim);
	}

	.head-meta .handle {
		color: var(--text);
		font-weight: 500;
	}

	.tagline {
		margin: 8px 0 0;
		font-size: 14px;
		color: var(--text-dim);
		max-width: 640px;
	}

	.head-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 16px;
	}

	.tabs {
		display: flex;
		gap: 24px;
		border-bottom: 1px solid var(--border);
		margin-bottom: 24px;
	}

	.tab {
		padding: 12px 0;
		border-bottom: 2px solid transparent;
		font-size: 15px;
		font-weight: 500;
		color: var(--text-dim);
		text-transform: uppercase;
		letter-spacing: 0.4px;
	}

	.tab.active {
		color: var(--text);
		border-bottom-color: var(--text);
	}

	.sorts {
		display: flex;
		gap: 12px;
		margin-bottom: 24px;
	}

	.sort {
		height: 32px;
		padding: 0 12px;
		display: inline-flex;
		align-items: center;
		border-radius: var(--radius-sm);
		background: var(--chip-bg);
		font-size: 14px;
		font-weight: 500;
	}

	.sort.active {
		background: var(--chip-active-bg);
		color: var(--chip-active-text);
	}

	.playlist-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
		gap: 16px;
	}

	.playlist-card {
		display: flex;
		gap: 12px;
		align-items: center;
		padding: 16px;
		border-radius: var(--radius-md);
		background: var(--surface);
	}

	.playlist-card:hover {
		background: var(--surface-hover);
	}

	.playlist-title {
		font-weight: 500;
	}

	.playlist-meta {
		font-size: 12px;
		color: var(--text-dim);
	}

	.about {
		max-width: 720px;
	}

	.description {
		white-space: pre-wrap;
		font-size: 14px;
		line-height: 20px;
	}

	.description.muted {
		color: var(--text-dim);
	}

	dl {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
		gap: 16px;
		margin: 24px 0 0;
	}

	dt {
		font-size: 12px;
		color: var(--text-dim);
	}

	dd {
		margin: 2px 0 0;
		font-size: 14px;
	}

	@media (max-width: 656px) {
		.channel {
			padding: 0 12px 40px;
		}
		.head {
			flex-direction: column;
			align-items: flex-start;
		}
	}
</style>

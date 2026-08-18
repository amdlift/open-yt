<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import Avatar from '$lib/components/Avatar.svelte';
	import Description from '$lib/components/Description.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Player from '$lib/components/Player.svelte';
	import VideoRow from '$lib/components/VideoRow.svelte';
	import { formatBytes, formatCompact, formatDateLong, formatViews } from '$lib/format';
	import { playlists } from '$lib/stores/playlists.svelte';
	import { toasts } from '$lib/stores/toasts.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import type { PageData } from './$types';

	type Props = { data: PageData };
	const { data }: Props = $props();

	let theater = $state(false);

	// Optimistic state is keyed by id so navigating to another video never shows a stale vote.
	let voteOverrides = $state<Record<number, { mine: number; up: number }>>({});
	let followOverrides = $state<Record<number, boolean>>({});

	const mine = $derived(voteOverrides[data.video.id]?.mine ?? data.likeState.mine);
	const up = $derived(voteOverrides[data.video.id]?.up ?? data.likeState.up);
	const following = $derived(
		data.channel ? (followOverrides[data.channel.id] ?? data.channel.following) : false
	);

	const playable = $derived(data.video.status === 'downloaded');

	const nextInQueue = $derived.by(() => {
		if (data.queue.length === 0) return null;
		const index = data.queue.findIndex((item) => item.ytId === data.video.ytId);
		return index >= 0 && index < data.queue.length - 1 ? data.queue[index + 1] : null;
	});

	async function vote(value: 1 | -1) {
		const videoId = data.video.id;
		const next = mine === value ? 0 : value;
		voteOverrides[videoId] = {
			mine: next,
			up: up + ((next === 1 ? 1 : 0) - (mine === 1 ? 1 : 0))
		};

		const res = await fetch(`/api/videos/${videoId}/like`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ value: next })
		});

		if (res.ok) voteOverrides[videoId] = (await res.json()) as { mine: number; up: number };
		else {
			delete voteOverrides[videoId];
			toasts.push('Could not record that.');
		}
	}

	async function toggleFollow() {
		if (!data.channel) return;
		const channelId = data.channel.id;
		const next = !following;
		followOverrides[channelId] = next;

		const res = await fetch(`/api/sources/${channelId}/follow`, {
			method: next ? 'POST' : 'DELETE'
		});
		if (!res.ok) {
			followOverrides[channelId] = !next;
			toasts.push('Could not update your subscription.');
			return;
		}
		await invalidateAll();
	}

	async function redownload() {
		const res = await fetch(`/api/videos/${data.video.id}/download`, { method: 'POST' });
		toasts.push(res.ok ? 'Queued for download' : 'Could not queue that download.');
		if (res.ok) await invalidateAll();
	}

	function reportProgress(positionS: number, durationS: number, ended: boolean) {
		void fetch('/api/progress', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			keepalive: true,
			body: JSON.stringify({ videoId: data.video.id, positionS, durationS, ended })
		});
	}

	async function share() {
		const url = new URL(location.href);
		try {
			await navigator.clipboard.writeText(url.toString());
			toasts.push('Link copied to clipboard');
		} catch {
			toasts.push(url.toString());
		}
	}
</script>

<div class="watch" class:theater>
	<div class="primary">
		<div class="stage" class:theater>
			{#if playable}
				<Player
					videoId={data.video.id}
					version={data.video.downloadedAt}
					title={data.video.title}
					hasSubtitles={data.video.hasSubtitles}
					startAt={data.watch.completed ? 0 : data.watch.positionS}
					chapters={data.video.chapters}
					sponsorSegments={data.video.sponsorSegments}
					autoSkipSponsors={data.autoSkipSponsors}
					{theater}
					onToggleTheater={ui.phone ? undefined : () => (theater = !theater)}
					onProgress={reportProgress}
					onEnded={() => nextInQueue && goto(`/watch?v=${nextInQueue.ytId}&list=${data.listId}`)}
				/>
			{:else}
				<div class="unavailable">
					<Icon name="download" size={48} />
					<h2>
						{data.video.status === 'expired'
							? 'This video was removed by the retention policy'
							: data.video.status === 'unavailable'
								? 'YouTube no longer has this video'
								: 'This video has not finished downloading'}
					</h2>
					{#if data.video.failureReason}
						<p class="reason">{data.video.failureReason}</p>
					{/if}
					{#if data.video.status !== 'unavailable'}
						<button class="pill pill--primary" type="button" onclick={redownload}>
							<Icon name="download" size={20} /> Download now
						</button>
					{/if}
				</div>
			{/if}
		</div>

		<h1>{data.video.title}</h1>

		<div class="meta-row">
			{#if data.channel}
				<a class="channel" href="/channel/{data.channel.slug}">
					<Avatar name={data.channel.title} src={data.channel.avatarUrl} size={40} />
					<span class="channel-text">
						<span class="channel-name">{data.channel.title}</span>
						<span class="channel-subs">
							{data.channel.subscriberCount
								? `${formatCompact(data.channel.subscriberCount)} subscribers`
								: (data.channel.handle ?? '')}
						</span>
					</span>
				</a>

				<button class="pill" class:pill--primary={!following} type="button" onclick={toggleFollow}>
					{following ? 'Subscribed' : 'Subscribe'}
				</button>
			{/if}

			<div class="actions">
				<div class="votes">
					<button class="vote" class:on={mine === 1} type="button" onclick={() => vote(1)}>
						<Icon name="like" size={24} />
						<span>{up > 0 ? formatCompact(up) : 'Like'}</span>
					</button>
					<span class="divider"></span>
					<button class="vote" class:on={mine === -1} type="button" onclick={() => vote(-1)}>
						<Icon name="dislike" size={24} />
					</button>
				</div>

				<button class="pill" type="button" onclick={share}>
					<Icon name="share" size={22} /> Share
				</button>

				<button
					class="pill"
					type="button"
					onclick={() => playlists.quickSave(data.video.id, 'watch')}
				>
					<Icon name="save" size={22} /> Save
				</button>

				{#if data.isAdmin && data.video.status === 'downloaded'}
					<a class="pill" href="/api/videos/{data.video.id}/stream" download>
						<Icon name="download" size={22} /> File
					</a>
				{/if}
			</div>
		</div>

		<Description
			description={data.video.description}
			viewCount={data.video.viewCount}
			uploadDate={data.video.uploadDate}
			chapters={data.video.chapters}
			footnote={[
				data.video.resolution,
				data.video.fileSize ? formatBytes(data.video.fileSize) : null
			]
				.filter(Boolean)
				.join(' • ')}
		/>
	</div>

	<aside class="secondary">
		{#if data.queue.length > 0}
			<section class="queue">
				<header>Playlist</header>
				{#each data.queue as item (item.id)}
					<VideoRow
						video={item}
						href="/watch?v={item.ytId}&list={data.listId}"
						active={item.ytId === data.video.ytId}
					/>
				{/each}
			</section>
		{/if}

		<h2 class="up-next">Up next</h2>
		{#each data.related as item (item.id)}
			<VideoRow video={item} />
		{/each}
	</aside>
</div>

<style>
	.watch {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 402px;
		gap: 24px;
		max-width: 1754px;
		margin: 0 auto;
		padding: 24px;
	}

	.watch.theater {
		grid-template-columns: minmax(0, 1fr);
		padding: 0 0 24px;
	}

	.stage.theater {
		max-height: calc(100vh - var(--masthead-total));
	}

	.watch.theater .primary > :not(.stage) {
		max-width: 1280px;
		margin-left: auto;
		margin-right: auto;
		padding: 0 24px;
	}

	.watch.theater .secondary {
		max-width: 1280px;
		margin: 0 auto;
		padding: 0 24px;
	}

	.unavailable {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 12px;
		aspect-ratio: 16 / 9;
		border-radius: var(--radius-md);
		background: var(--surface);
		color: var(--text-dim);
		text-align: center;
		padding: 24px;
	}

	.unavailable h2 {
		font-size: 18px;
		color: var(--text);
	}

	.reason {
		margin: 0;
		max-width: 520px;
		font-size: 13px;
		color: var(--text-faint);
	}

	h1 {
		margin: 12px 0 8px;
		font-size: 20px;
		font-weight: 700;
		line-height: 28px;
	}

	.meta-row {
		display: flex;
		align-items: center;
		gap: 16px;
		flex-wrap: wrap;
		padding-bottom: 12px;
	}

	.channel {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.channel-text {
		display: flex;
		flex-direction: column;
	}

	.channel-name {
		font-size: 16px;
		font-weight: 500;
	}

	.channel-subs {
		font-size: 12px;
		color: var(--text-dim);
	}

	.actions {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-left: auto;
		flex-wrap: wrap;
	}

	.votes {
		display: flex;
		align-items: center;
		height: 36px;
		border-radius: 18px;
		background: var(--btn-bg);
		overflow: hidden;
	}

	.vote {
		display: flex;
		align-items: center;
		gap: 6px;
		height: 36px;
		padding: 0 14px;
		font-size: 14px;
		font-weight: 500;
	}

	.vote:hover {
		background: var(--btn-bg-hover);
	}

	.vote.on {
		color: var(--accent-blue);
	}

	.divider {
		width: 1px;
		height: 24px;
		background: var(--border);
	}

	.secondary {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.up-next {
		font-size: 16px;
		font-weight: 500;
		padding: 4px 0 8px;
	}

	.queue {
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		padding: 8px;
		margin-bottom: 16px;
		max-height: 420px;
		overflow-y: auto;
	}

	.queue header {
		padding: 4px 8px 12px;
		font-size: 16px;
		font-weight: 500;
	}

	@media (max-width: 1200px) {
		.watch {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	@media (max-width: 656px) {
		.watch {
			padding: 0 0 24px;
		}
		.primary > :not(.stage) {
			padding: 0 12px;
		}
		.secondary {
			padding: 0 12px;
		}
		/* Edge-to-edge video, as YouTube does on a phone. */
		.stage :global(.player) {
			border-radius: 0;
		}
		h1 {
			font-size: 17px;
			line-height: 24px;
		}
		.actions {
			margin-left: 0;
			width: 100%;
		}
	}
</style>

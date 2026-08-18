<script lang="ts">
	import { page } from '$app/state';
	import Avatar from './Avatar.svelte';
	import Icon from './Icon.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import type { IconName } from '$lib/icons';
	import type { SourceSummary } from '$lib/types';

	type Props = { subscriptions: SourceSummary[]; isAdmin: boolean; mini: boolean };
	const { subscriptions, isAdmin, mini }: Props = $props();

	const PRIMARY: { href: string; icon: IconName; label: string }[] = [
		{ href: '/', icon: 'home', label: 'Home' },
		{ href: '/feed/subscriptions', icon: 'subscriptions', label: 'Subscriptions' },
		{ href: '/feed/you', icon: 'person', label: 'You' }
	];

	const LIBRARY: { href: string; icon: IconName; label: string }[] = [
		{ href: '/feed/history', icon: 'history', label: 'History' },
		{ href: '/feed/playlists', icon: 'playlist', label: 'Playlists' },
		{ href: '/feed/watch-later', icon: 'clock', label: 'Watch later' },
		{ href: '/feed/liked', icon: 'like', label: 'Liked videos' }
	];

	const ADMIN: { href: string; icon: IconName; label: string }[] = [
		{ href: '/admin/sources', icon: 'tune', label: 'Sources' },
		{ href: '/admin/queue', icon: 'queue', label: 'Download queue' },
		{ href: '/admin/users', icon: 'users', label: 'Users' },
		{ href: '/admin/settings', icon: 'settings', label: 'Settings' }
	];

	const current = $derived(page.url.pathname + page.url.search);

	function isActive(href: string) {
		if (href === '/') return page.url.pathname === '/';
		return current === href || page.url.pathname.startsWith(`${href}/`);
	}
</script>

<nav class="guide" class:mini aria-label="Main">
	{#if mini}
		{#each PRIMARY as item (item.href)}
			<a class="mini-item" href={item.href} class:active={isActive(item.href)}>
				<Icon name={item.icon} size={24} />
				<span>{item.label}</span>
			</a>
		{/each}
		<a class="mini-item" href="/feed/history" class:active={isActive('/feed/history')}>
			<Icon name="history" size={24} />
			<span>History</span>
		</a>
	{:else}
		<section>
			{#each PRIMARY as item (item.href)}
				<a class="item" href={item.href} class:active={isActive(item.href)}>
					<Icon name={item.icon} size={24} />
					<span>{item.label}</span>
				</a>
			{/each}
		</section>

		<hr />

		<section>
			<h3>You</h3>
			{#each LIBRARY as item (item.href)}
				<a class="item" href={item.href} class:active={isActive(item.href)}>
					<Icon name={item.icon} size={24} />
					<span>{item.label}</span>
				</a>
			{/each}
		</section>

		{#if subscriptions.length > 0}
			<hr />
			<section>
				<h3>Subscriptions</h3>
				{#each subscriptions as source (source.id)}
					<a
						class="item"
						href="/channel/{source.slug}"
						class:active={page.url.pathname === `/channel/${source.slug}`}
					>
						<Avatar name={source.title} src={source.avatarUrl} size={24} />
						<span>{source.title}</span>
					</a>
				{/each}
			</section>
		{/if}

		{#if isAdmin}
			<hr />
			<section>
				<h3>Admin</h3>
				{#each ADMIN as item (item.href)}
					<a class="item" href={item.href} class:active={isActive(item.href)}>
						<Icon name={item.icon} size={24} />
						<span>{item.label}</span>
					</a>
				{/each}
			</section>
		{/if}

		<hr />
		<footer>
			<p>open-yt — a self-hosted frontend for yt-dlp.</p>
		</footer>
	{/if}
</nav>

<style>
	.guide {
		width: var(--guide-w);
		padding: 12px;
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-gutter: stable;
	}

	.guide.mini {
		width: var(--guide-mini-w);
		padding: 4px 0;
	}

	section {
		display: flex;
		flex-direction: column;
	}

	h3 {
		padding: 6px 12px;
		font-size: 16px;
		font-weight: 500;
	}

	hr {
		height: 1px;
		margin: 12px 0;
		border: 0;
		background: var(--border);
	}

	.item {
		display: flex;
		align-items: center;
		gap: 24px;
		height: 40px;
		padding: 0 12px;
		border-radius: var(--radius-sm);
		font-size: 14px;
	}

	.item span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.item:hover {
		background: var(--surface-hover);
	}

	.item.active {
		background: var(--surface-hover);
		font-weight: 500;
	}

	.mini-item {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		padding: 16px 0 14px;
		border-radius: var(--radius-sm);
		margin: 0 4px;
		font-size: 10px;
		text-align: center;
	}

	.mini-item:hover {
		background: var(--surface-hover);
	}

	.mini-item.active {
		background: var(--surface-hover);
	}

	footer {
		padding: 0 12px 24px;
		color: var(--text-faint);
		font-size: 12px;
	}

	footer p {
		margin: 0;
	}
</style>

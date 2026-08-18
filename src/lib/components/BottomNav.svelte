<script lang="ts">
	import { page } from '$app/state';
	import Icon from './Icon.svelte';
	import type { IconName } from '$lib/icons';

	const TABS: { href: string; icon: IconName; activeIcon: IconName; label: string }[] = [
		{ href: '/', icon: 'home', activeIcon: 'home-filled', label: 'Home' },
		{
			href: '/feed/subscriptions',
			icon: 'subscriptions',
			activeIcon: 'subscriptions',
			label: 'Subscriptions'
		},
		{ href: '/feed/you', icon: 'person', activeIcon: 'person', label: 'You' }
	];

	function isActive(href: string) {
		if (href === '/') return page.url.pathname === '/';
		return page.url.pathname === href || page.url.pathname.startsWith(`${href}/`);
	}
</script>

<nav class="bottom-nav" aria-label="Primary">
	{#each TABS as tab (tab.href)}
		{@const active = isActive(tab.href)}
		<a href={tab.href} class:active aria-current={active ? 'page' : undefined}>
			<Icon name={active ? tab.activeIcon : tab.icon} size={24} />
			<span>{tab.label}</span>
		</a>
	{/each}
</nav>

<style>
	.bottom-nav {
		position: fixed;
		inset: auto 0 0 0;
		z-index: 40;
		display: flex;
		background: var(--bg-masthead);
		border-top: 1px solid var(--border);
		/* Sits above the iPhone home indicator rather than under it. */
		padding-bottom: env(safe-area-inset-bottom);
	}

	a {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 4px;
		min-height: 48px;
		padding: 8px 0 6px;
		font-size: 10px;
		color: var(--text-dim);
	}

	a.active {
		color: var(--text);
	}

	span {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		padding: 0 4px;
	}
</style>

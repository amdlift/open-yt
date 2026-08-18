<script lang="ts">
	import { page } from '$app/state';
	import Icon from '$lib/components/Icon.svelte';
	import { formatBytes } from '$lib/format';
	import type { IconName } from '$lib/icons';
	import type { LayoutData } from './$types';

	type Props = { data: LayoutData; children: import('svelte').Snippet };
	const { data, children }: Props = $props();

	const TABS: { href: string; label: string; icon: IconName }[] = [
		{ href: '/admin/sources', label: 'Sources', icon: 'tune' },
		{ href: '/admin/queue', label: 'Queue', icon: 'queue' },
		{ href: '/admin/users', label: 'Users', icon: 'users' },
		{ href: '/admin/settings', label: 'Settings', icon: 'settings' }
	];
</script>

<div class="admin">
	<header>
		<h1>Admin</h1>
		<div class="summary">
			<span>{data.library.downloaded} downloaded</span>
			<span>{data.library.pending} pending</span>
			<span>{data.library.expired} expired</span>
			<span>{formatBytes(data.library.bytes)} on disk</span>
			{#if data.queue.running > 0 || data.queue.queued > 0}
				<span class="busy">
					{data.queue.running} running · {data.queue.queued} queued
				</span>
			{/if}
		</div>
	</header>

	<nav>
		{#each TABS as tab (tab.href)}
			<a class="tab" class:active={page.url.pathname === tab.href} href={tab.href}>
				<Icon name={tab.icon} size={20} />
				{tab.label}
			</a>
		{/each}
	</nav>

	{@render children()}
</div>

<style>
	.admin {
		max-width: 1200px;
		padding: 24px;
	}

	header {
		margin-bottom: 16px;
	}

	h1 {
		font-size: 24px;
		font-weight: 700;
	}

	.summary {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		margin-top: 6px;
		font-size: 13px;
		color: var(--text-dim);
	}

	.busy {
		color: var(--accent-blue);
	}

	nav {
		display: flex;
		gap: 8px;
		border-bottom: 1px solid var(--border);
		margin-bottom: 24px;
		/* Four tabs do not fit a phone; scroll the strip rather than the page. */
		overflow-x: auto;
		scrollbar-width: none;
	}

	nav::-webkit-scrollbar {
		display: none;
	}

	.tab {
		flex: none;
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

	.admin :global(.panel) {
		padding: 16px;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		margin-bottom: 16px;
	}

	.admin :global(.panel h2) {
		font-size: 16px;
		margin-bottom: 12px;
	}

	.admin :global(.form-grid) {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		gap: 16px;
	}

	.admin :global(.field) {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 12px;
		color: var(--text-dim);
	}

	.admin :global(.field input),
	.admin :global(.field select) {
		height: 40px;
		padding: 0 10px;
		border: 1px solid var(--input-border);
		border-radius: var(--radius-sm);
		background: var(--input-bg);
		font-size: 14px;
	}

	.admin :global(.field input:focus),
	.admin :global(.field select:focus) {
		outline: none;
		border-color: var(--accent-blue);
	}

	.admin :global(.check) {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 14px;
		color: var(--text);
	}

	@media (max-width: 656px) {
		.admin {
			padding: 16px 12px;
		}
	}
</style>

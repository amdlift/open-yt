<script lang="ts">
	import Icon from './Icon.svelte';
	import type { IconName } from '$lib/icons';

	type Props = {
		icon?: IconName;
		title: string;
		body?: string;
		actionLabel?: string;
		actionHref?: string;
	};

	const { icon = 'film', title, body, actionLabel, actionHref }: Props = $props();
</script>

<div class="empty">
	<Icon name={icon} size={48} />
	<h2>{title}</h2>
	{#if body}<p>{body}</p>{/if}
	{#if actionLabel && actionHref}
		<a class="pill pill--blue" href={actionHref}>{actionLabel}</a>
	{/if}
</div>

<style>
	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
		padding: 80px 24px;
		text-align: center;
		color: var(--text-dim);
	}

	h2 {
		font-size: 20px;
		color: var(--text);
	}

	p {
		margin: 0;
		max-width: 480px;
		font-size: 14px;
	}

	a {
		margin-top: 8px;
	}
</style>

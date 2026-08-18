<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		open: boolean;
		align?: 'left' | 'right';
		width?: number;
		onclose: () => void;
		children: Snippet;
	};

	const { open, align = 'right', width = 240, onclose, children }: Props = $props();

	let panel = $state<HTMLDivElement | null>(null);

	$effect(() => {
		if (!open) return;

		const onPointerDown = (event: PointerEvent) => {
			if (panel && !panel.contains(event.target as Node)) onclose();
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') onclose();
		};

		// Deferred so the click that opened the menu does not immediately close it.
		const id = setTimeout(() => document.addEventListener('pointerdown', onPointerDown), 0);
		document.addEventListener('keydown', onKeyDown);

		return () => {
			clearTimeout(id);
			document.removeEventListener('pointerdown', onPointerDown);
			document.removeEventListener('keydown', onKeyDown);
		};
	});
</script>

{#if open}
	<div
		bind:this={panel}
		class="menu"
		class:left={align === 'left'}
		style="--menu-w: {width}px"
		role="menu"
		tabindex="-1"
	>
		{@render children()}
	</div>
{/if}

<style>
	.menu {
		position: absolute;
		top: calc(100% + 4px);
		right: 0;
		z-index: 40;
		min-width: var(--menu-w);
		padding: 8px 0;
		border-radius: var(--radius-md);
		background: var(--surface);
		box-shadow: var(--shadow-menu);
		color: var(--text);
		font-size: 14px;
	}

	.menu.left {
		right: auto;
		left: 0;
	}

	.menu :global(.menu-item) {
		display: flex;
		align-items: center;
		gap: 16px;
		width: 100%;
		padding: 0 16px;
		height: 36px;
		text-align: left;
		white-space: nowrap;
	}

	.menu :global(.menu-item:hover) {
		background: var(--surface-hover);
	}

	.menu :global(.menu-item[disabled]) {
		opacity: 0.5;
		cursor: default;
	}

	.menu :global(.menu-sep) {
		height: 1px;
		margin: 8px 0;
		background: var(--border);
	}

	.menu :global(.menu-label) {
		padding: 4px 16px 8px;
		color: var(--text-dim);
		font-size: 12px;
		text-transform: uppercase;
		letter-spacing: 0.5px;
	}
</style>

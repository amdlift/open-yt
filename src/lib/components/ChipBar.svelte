<script lang="ts">
	type Props = { chips: readonly string[]; active: string; hrefFor: (chip: string) => string };
	const { chips, active, hrefFor }: Props = $props();
</script>

<div class="chipbar">
	{#each chips as chip (chip)}
		<a class="chip" class:active={chip === active} href={hrefFor(chip)}>{chip}</a>
	{/each}
</div>

<style>
	.chipbar {
		position: sticky;
		top: 0;
		z-index: 15;
		display: flex;
		gap: 12px;
		padding: 12px 0;
		overflow-x: auto;
		background: var(--bg);
		scrollbar-width: none;
	}

	.chipbar::-webkit-scrollbar {
		display: none;
	}

	.chip {
		flex: none;
		height: 32px;
		padding: 0 12px;
		display: inline-flex;
		align-items: center;
		border-radius: var(--radius-sm);
		background: var(--chip-bg);
		font-size: 14px;
		font-weight: 500;
		white-space: nowrap;
	}

	.chip:hover {
		background: var(--chip-bg-hover);
	}

	.chip.active {
		background: var(--chip-active-bg);
		color: var(--chip-active-text);
	}
</style>

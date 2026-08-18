<script lang="ts">
	import { initials } from '$lib/format';

	type Props = {
		name: string;
		src?: string | null;
		size?: number;
		color?: string;
	};

	const { name, src = null, size = 36, color = '#3ea6ff' }: Props = $props();
</script>

{#if src}
	<img
		class="avatar"
		{src}
		alt=""
		width={size}
		height={size}
		style="--size: {size}px"
		loading="lazy"
	/>
{:else}
	<span class="avatar fallback" style="--size: {size}px; --bg: {color}; --fs: {size * 0.45}px">
		{initials(name)}
	</span>
{/if}

<style>
	.avatar {
		width: var(--size);
		height: var(--size);
		border-radius: 50%;
		flex: none;
		object-fit: cover;
		background: var(--surface);
	}

	.fallback {
		display: grid;
		place-items: center;
		background: var(--bg);
		color: #fff;
		font-size: var(--fs);
		font-weight: 500;
		line-height: 1;
		text-transform: uppercase;
		user-select: none;
	}
</style>

<script lang="ts">
	import { PATHS, type IconName } from '$lib/icons';

	type Props = { name: IconName; size?: number; class?: string };
	const { name, size = 24, class: className = '' }: Props = $props();
</script>

<svg
	class={className}
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="currentColor"
	aria-hidden="true"
	focusable="false"
>
	<path d={PATHS[name]} />
</svg>

<style>
	svg {
		display: block;
		flex: none;
	}
</style>

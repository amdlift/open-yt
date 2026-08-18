<script lang="ts">
	type Props = { name?: string };
	const { name = 'open-yt' }: Props = $props();
</script>

<a class="logo" href="/" aria-label="{name} home">
	<svg viewBox="0 0 28 20" width="28" height="20" aria-hidden="true">
		<path
			fill="#f00"
			d="M27.97 3.12A3.52 3.52 0 0 0 25.45.6C23.22 0 14.28 0 14.28 0S5.35 0 3.12.6A3.52 3.52 0 0 0 .6 3.12C0 5.35 0 10 0 10s0 4.65.6 6.88a3.52 3.52 0 0 0 2.52 2.52c2.23.6 11.16.6 11.16.6s8.94 0 11.17-.6a3.52 3.52 0 0 0 2.52-2.52c.6-2.23.6-6.88.6-6.88s0-4.65-.6-6.88Z"
		/>
		<path fill="#fff" d="M11.43 14.29 18.85 10l-7.42-4.29v8.58Z" />
	</svg>
	<span class="wordmark">{name}</span>
</a>

<style>
	.logo {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 18px 14px 18px 16px;
		flex: none;
	}

	.wordmark {
		font-size: 20px;
		font-weight: 500;
		letter-spacing: -0.5px;
		white-space: nowrap;
	}
</style>

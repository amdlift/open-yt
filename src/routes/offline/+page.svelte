<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import Logo from '$lib/components/Logo.svelte';
</script>

<svelte:head><title>Offline — open-yt</title></svelte:head>

<div class="offline">
	<Logo />
	<Icon name="film" size={48} />
	<h1>You're offline</h1>
	<p>
		open-yt streams from your own server, so it needs a connection to that machine. Check your
		network and try again.
	</p>
	<button class="pill pill--primary" type="button" onclick={() => location.reload()}>
		<Icon name="refresh" size={20} /> Try again
	</button>
</div>

<style>
	.offline {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 16px;
		min-height: 100vh;
		padding: 24px;
		padding-bottom: calc(24px + env(safe-area-inset-bottom));
		text-align: center;
		color: var(--text-dim);
	}

	h1 {
		font-size: 22px;
		color: var(--text);
	}

	p {
		margin: 0;
		max-width: 380px;
		font-size: 14px;
		line-height: 20px;
	}
</style>

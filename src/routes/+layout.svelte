<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import BottomNav from '$lib/components/BottomNav.svelte';
	import Guide from '$lib/components/Guide.svelte';
	import Masthead from '$lib/components/Masthead.svelte';
	import ToastHost from '$lib/components/ToastHost.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import type { LayoutData } from './$types';

	type Props = { data: LayoutData; children: import('svelte').Snippet };
	const { data, children }: Props = $props();

	const bare = $derived(!data.user);
	const isWatch = $derived(page.url.pathname === '/watch');
	const showGuide = $derived(!bare && ui.guideOpen && !isWatch && !ui.narrow);
	const showMini = $derived(!bare && !showGuide && !ui.narrow);
	let fullscreen = $state(false);

	const showBottomNav = $derived(!bare && ui.phone && !fullscreen);

	$effect(() => {
		ui.measure(window.innerWidth);
	});

	// A fullscreen player must not have a navigation bar floating over it.
	$effect(() => {
		const onChange = () => (fullscreen = document.fullscreenElement !== null);
		document.addEventListener('fullscreenchange', onChange);
		return () => document.removeEventListener('fullscreenchange', onChange);
	});
</script>

<svelte:head><title>{page.data.title ?? data.instanceName}</title></svelte:head>

<svelte:window onresize={() => ui.measure(window.innerWidth)} />

{#if bare}
	{@render children()}
{:else}
	<Masthead user={data.user!} instanceName={data.instanceName} />

	<div class="shell">
		{#if showGuide || showMini}
			<aside class="guide-slot" class:mini={showMini}>
				<Guide
					subscriptions={data.subscriptions}
					isAdmin={data.user!.role === 'admin'}
					mini={showMini}
				/>
			</aside>
		{/if}

		{#if ui.narrow && ui.overlayOpen}
			<div
				class="scrim"
				role="button"
				tabindex="-1"
				aria-label="Close sidebar"
				onclick={() => ui.closeOverlay()}
				onkeydown={(event) => event.key === 'Enter' && ui.closeOverlay()}
			></div>
			<aside class="guide-overlay">
				<Guide
					subscriptions={data.subscriptions}
					isAdmin={data.user!.role === 'admin'}
					mini={false}
				/>
			</aside>
		{/if}

		<main class:full={!showGuide && !showMini} class:with-bottom-nav={showBottomNav}>
			{@render children()}
		</main>
	</div>

	{#if showBottomNav}
		<BottomNav />
	{/if}

	<ToastHost />
{/if}

<style>
	.shell {
		display: flex;
		padding-top: var(--masthead-total);
		min-height: 100vh;
	}

	.guide-slot {
		position: fixed;
		top: var(--masthead-total);
		left: 0;
		bottom: 0;
		display: flex;
		width: var(--guide-w);
		background: var(--bg);
		z-index: 20;
	}

	.guide-slot.mini {
		width: var(--guide-mini-w);
	}

	main {
		flex: 1;
		min-width: 0;
		margin-left: var(--guide-w);
	}

	.guide-slot.mini ~ main {
		margin-left: var(--guide-mini-w);
	}

	main.full {
		margin-left: 0;
	}

	/* Keeps the last row of cards clear of the fixed bottom bar and the home indicator. */
	main.with-bottom-nav {
		padding-bottom: calc(56px + env(safe-area-inset-bottom));
	}

	.scrim {
		position: fixed;
		inset: var(--masthead-total) 0 0 0;
		z-index: 45;
		background: var(--overlay);
		border: 0;
	}

	.guide-overlay {
		position: fixed;
		top: var(--masthead-total);
		left: 0;
		bottom: 0;
		z-index: 46;
		display: flex;
		width: var(--guide-w);
		background: var(--bg);
	}
</style>

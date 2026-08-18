<script lang="ts">
	import Avatar from './Avatar.svelte';
	import Icon from './Icon.svelte';
	import Logo from './Logo.svelte';
	import Menu from './Menu.svelte';
	import SearchBar from './SearchBar.svelte';
	import { ui } from '$lib/stores/ui.svelte';
	import type { SessionUser } from '$lib/server/auth';

	type Props = { user: SessionUser; instanceName: string };
	const { user, instanceName }: Props = $props();

	let accountOpen = $state(false);
	let searchOpen = $state(false);

	// A full search field cannot share a 335px bar with the logo and avatar, so on phones it
	// collapses to an icon that expands over the whole masthead row, as YouTube mobile does.
	const showInlineSearch = $derived(!ui.phone);

	$effect(() => {
		if (!ui.phone) searchOpen = false;
	});

	async function setTheme(theme: 'dark' | 'light') {
		accountOpen = false;
		document.documentElement.dataset.theme = theme;
		await fetch('/api/theme', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ theme })
		});
	}
</script>

<header class="masthead">
	{#if searchOpen}
		<button
			class="icon-btn"
			type="button"
			aria-label="Close search"
			onclick={() => (searchOpen = false)}
		>
			<Icon name="chevron-left" size={24} />
		</button>
		<div class="search-overlay">
			<SearchBar autofocus />
		</div>
	{:else}
		<div class="start">
			<button
				class="icon-btn"
				type="button"
				aria-label="Toggle sidebar"
				onclick={() => ui.toggleGuide()}
			>
				<Icon name="menu" size={24} />
			</button>
			<Logo name={instanceName} />
		</div>

		{#if showInlineSearch}
			<div class="middle">
				<SearchBar />
			</div>
		{:else}
			<div class="middle-spacer"></div>
		{/if}

		<div class="end">
			{#if !showInlineSearch}
				<button
					class="icon-btn"
					type="button"
					aria-label="Search"
					onclick={() => (searchOpen = true)}
				>
					<Icon name="search" size={24} />
				</button>
			{/if}

			{#if user.role === 'admin'}
				<a class="icon-btn" href="/admin/sources" aria-label="Admin" title="Admin">
					<Icon name="tune" size={24} />
				</a>
			{/if}

			<div class="account">
				<button
					class="avatar-btn"
					type="button"
					aria-label="Account menu"
					aria-expanded={accountOpen}
					onclick={() => (accountOpen = !accountOpen)}
				>
					<Avatar name={user.username} size={32} color={user.avatarColor} />
				</button>

				<Menu open={accountOpen} onclose={() => (accountOpen = false)} width={280}>
					<div class="who">
						<Avatar name={user.username} size={40} color={user.avatarColor} />
						<div>
							<div class="who-name">{user.username}</div>
							<div class="who-role">{user.role === 'admin' ? 'Administrator' : 'Member'}</div>
						</div>
					</div>
					<div class="menu-sep"></div>

					<a class="menu-item" href="/feed/you" onclick={() => (accountOpen = false)}>
						<Icon name="person" size={24} /> Your library
					</a>
					<a class="menu-item" href="/feed/history" onclick={() => (accountOpen = false)}>
						<Icon name="history" size={24} /> History
					</a>
					{#if user.role === 'admin'}
						<a class="menu-item" href="/admin/sources" onclick={() => (accountOpen = false)}>
							<Icon name="tune" size={24} /> Admin settings
						</a>
					{/if}

					<div class="menu-sep"></div>
					<button class="menu-item" type="button" onclick={() => setTheme('dark')}>
						<Icon name="moon" size={24} /> Dark theme
					</button>
					<button class="menu-item" type="button" onclick={() => setTheme('light')}>
						<Icon name="sun" size={24} /> Light theme
					</button>

					<div class="menu-sep"></div>
					<form method="POST" action="/logout">
						<button class="menu-item" type="submit">
							<Icon name="logout" size={24} /> Sign out
						</button>
					</form>
				</Menu>
			</div>
		</div>
	{/if}
</header>

<style>
	.masthead {
		position: fixed;
		inset: 0 0 auto 0;
		z-index: 50;
		display: flex;
		align-items: center;
		/* Taller by the top inset, with that inset as padding, so the background fills the area
		   behind the notch while the controls sit below it and stay tappable. */
		height: var(--masthead-total);
		padding: env(safe-area-inset-top) max(16px, env(safe-area-inset-right)) 0
			max(16px, env(safe-area-inset-left));
		background: var(--bg-masthead);
	}

	.middle-spacer {
		flex: 1;
	}

	.search-overlay {
		display: flex;
		flex: 1;
		min-width: 0;
		padding-right: 4px;
	}

	.start {
		display: flex;
		align-items: center;
		flex: none;
	}

	.middle {
		display: flex;
		flex: 1;
		min-width: 0;
		padding: 0 16px;
		justify-content: center;
	}

	.end {
		display: flex;
		align-items: center;
		gap: 8px;
		flex: none;
	}

	.account {
		position: relative;
	}

	.avatar-btn {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: 50%;
	}

	.who {
		display: flex;
		align-items: center;
		gap: 16px;
		padding: 8px 16px 12px;
	}

	.who-name {
		font-size: 16px;
		font-weight: 500;
	}

	.who-role {
		font-size: 12px;
		color: var(--text-dim);
	}

	@media (max-width: 656px) {
		.masthead {
			padding: env(safe-area-inset-top) max(4px, env(safe-area-inset-right)) 0
				max(4px, env(safe-area-inset-left));
		}
		.middle {
			padding: 0 4px;
		}
		/* The wordmark is the first thing to give up space on a narrow bar. */
		.start :global(.logo) {
			padding: 18px 4px;
		}
		.end {
			gap: 0;
		}
	}

	@media (max-width: 380px) {
		.start :global(.wordmark) {
			display: none;
		}
	}
</style>

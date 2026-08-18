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

	<div class="middle">
		<SearchBar />
	</div>

	<div class="end">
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
</header>

<style>
	.masthead {
		position: fixed;
		inset: 0 0 auto 0;
		z-index: 50;
		display: flex;
		align-items: center;
		height: var(--masthead-h);
		padding: 0 16px;
		background: var(--bg-masthead);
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
			padding: 0 8px;
		}
		.middle {
			padding: 0 4px;
		}
	}
</style>

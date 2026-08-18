<script lang="ts">
	import { enhance } from '$app/forms';
	import Avatar from '$lib/components/Avatar.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { timeAgo } from '$lib/format';
	import type { ActionData, PageData } from './$types';

	type Props = { data: PageData; form: ActionData };
	const { data, form }: Props = $props();

	let resetting = $state<number | null>(null);
	let confirmDelete = $state<number | null>(null);
</script>

{#if form && 'error' in form && form.error}
	<div class="notice error">{form.error}</div>
{:else if form && 'created' in form && form.created}
	<div class="notice">Created {form.created}.</div>
{/if}

<section class="panel">
	<h2>Add a user</h2>
	<form method="POST" action="?/create" use:enhance>
		<div class="form-grid">
			<label class="field">
				Username
				<input name="username" required minlength="3" maxlength="32" autocomplete="off" />
			</label>
			<label class="field">
				Password
				<input name="password" type="password" required minlength="8" autocomplete="new-password" />
			</label>
			<label class="field">
				Role
				<select name="role">
					<option value="user">Member</option>
					<option value="admin">Administrator</option>
				</select>
			</label>
			<div class="field submit">
				<span></span>
				<button class="pill pill--primary" type="submit">Create user</button>
			</div>
		</div>
	</form>
	<p class="hint">
		Members share the downloaded library but keep their own history, likes and playlists.
		Administrators can also add sources and change retention.
	</p>
</section>

<section class="panel">
	<h2>{data.users.length} user{data.users.length === 1 ? '' : 's'}</h2>

	<div class="users">
		{#each data.users as user (user.id)}
			<div class="user">
				<Avatar name={user.username} size={40} color={user.avatarColor} />

				<div class="who">
					<div class="name">
						{user.username}
						<span class="role" class:admin={user.role === 'admin'}>
							{user.role === 'admin' ? 'admin' : 'member'}
						</span>
					</div>
					<div class="stats">
						joined {timeAgo(user.createdAt)} · {user.watched} watched · {user.liked} liked ·
						{user.playlists} playlists
					</div>
				</div>

				<div class="user-actions">
					<form method="POST" action="?/setRole" use:enhance>
						<input type="hidden" name="id" value={user.id} />
						<input type="hidden" name="role" value={user.role === 'admin' ? 'user' : 'admin'} />
						<button class="pill" type="submit">
							{user.role === 'admin' ? 'Make member' : 'Make admin'}
						</button>
					</form>

					<button
						class="pill"
						type="button"
						onclick={() => (resetting = resetting === user.id ? null : user.id)}
					>
						Reset password
					</button>

					<button class="pill" type="button" onclick={() => (confirmDelete = user.id)}>
						<Icon name="trash" size={18} />
					</button>
				</div>

				{#if resetting === user.id}
					<form
						class="inline-form"
						method="POST"
						action="?/resetPassword"
						use:enhance={() => {
							resetting = null;
							return async ({ update }) => update();
						}}
					>
						<input type="hidden" name="id" value={user.id} />
						<input
							name="password"
							type="password"
							placeholder="New password"
							required
							minlength="8"
						/>
						<button class="pill pill--primary" type="submit">Save</button>
					</form>
				{/if}

				{#if confirmDelete === user.id}
					<div class="inline-form">
						<span>Delete {user.username} and all their history?</span>
						<form
							method="POST"
							action="?/delete"
							use:enhance={() => {
								confirmDelete = null;
								return async ({ update }) => update();
							}}
						>
							<input type="hidden" name="id" value={user.id} />
							<button class="pill" type="submit">Delete</button>
						</form>
						<button class="pill" type="button" onclick={() => (confirmDelete = null)}>Cancel</button
						>
					</div>
				{/if}
			</div>
		{/each}
	</div>
</section>

<style>
	.notice {
		padding: 10px 12px;
		margin-bottom: 16px;
		border-radius: var(--radius-sm);
		background: var(--surface);
		font-size: 13px;
	}

	.notice.error {
		background: rgba(255, 0, 51, 0.12);
		color: #ff6b81;
	}

	.submit {
		justify-content: flex-end;
	}

	.hint {
		margin: 12px 0 0;
		font-size: 12px;
		color: var(--text-dim);
		line-height: 18px;
	}

	.users {
		display: flex;
		flex-direction: column;
	}

	.user {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 16px;
		padding: 12px 0;
		border-bottom: 1px solid var(--border);
	}

	.user:last-child {
		border-bottom: 0;
	}

	.name {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 15px;
		font-weight: 500;
	}

	.role {
		padding: 1px 8px;
		border-radius: 10px;
		background: var(--chip-bg);
		font-size: 11px;
		font-weight: 400;
		text-transform: uppercase;
		letter-spacing: 0.4px;
		color: var(--text-dim);
	}

	.role.admin {
		background: rgba(62, 166, 255, 0.18);
		color: var(--accent-blue);
	}

	.stats {
		font-size: 12px;
		color: var(--text-dim);
	}

	.user-actions {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
		justify-content: flex-end;
	}

	.inline-form {
		grid-column: 1 / -1;
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
		font-size: 13px;
	}

	.inline-form input[type='password'] {
		height: 36px;
		padding: 0 10px;
		border: 1px solid var(--input-border);
		border-radius: var(--radius-sm);
		background: var(--input-bg);
		font-size: 14px;
	}

	@media (max-width: 800px) {
		.user {
			grid-template-columns: auto minmax(0, 1fr);
		}
		.user-actions {
			grid-column: 1 / -1;
			justify-content: flex-start;
		}
	}
</style>

<script lang="ts">
	import AuthShell from '$lib/components/AuthShell.svelte';
	import type { ActionData, PageData } from './$types';

	type Props = { data: PageData; form: ActionData };
	const { data, form }: Props = $props();

	let chosenMode = $state<'login' | 'register' | null>(null);
	const mode = $derived(chosenMode ?? (form?.register ? 'register' : 'login'));
</script>

<AuthShell
	heading={mode === 'login' ? 'Sign in' : 'Create an account'}
	sub={mode === 'login' ? data.instanceName : `Join ${data.instanceName}`}
>
	<form method="POST" action="?/{mode}">
		{#if form?.error}<div class="form-error">{form.error}</div>{/if}

		<label>
			Username
			<input name="username" value={form?.username ?? ''} required autocomplete="username" />
		</label>

		<label>
			Password
			<input
				name="password"
				type="password"
				required
				autocomplete={mode === 'login' ? 'current-password' : 'new-password'}
			/>
		</label>

		<button type="submit">{mode === 'login' ? 'Sign in' : 'Create account'}</button>

		{#if data.registrationOpen}
			<button
				class="switch"
				type="button"
				onclick={() => (chosenMode = mode === 'login' ? 'register' : 'login')}
			>
				{mode === 'login' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
			</button>
		{:else if mode === 'login'}
			<p class="hint">Ask an administrator for an account.</p>
		{/if}
	</form>
</AuthShell>

<style>
	.switch {
		color: var(--accent-blue);
		font-size: 13px;
	}
</style>

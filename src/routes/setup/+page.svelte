<script lang="ts">
	import AuthShell from '$lib/components/AuthShell.svelte';
	import type { ActionData } from './$types';

	type Props = { form: ActionData };
	const { form }: Props = $props();
</script>

<AuthShell
	heading="Create the first account"
	sub="This account becomes the administrator: it manages channels, retention and other users."
>
	<form method="POST">
		{#if form?.error}<div class="form-error">{form.error}</div>{/if}

		<label>
			Username
			<input name="username" value={form?.username ?? ''} required autocomplete="username" />
		</label>

		<label>
			Password
			<input name="password" type="password" required autocomplete="new-password" minlength="8" />
		</label>

		<label>
			Confirm password
			<input name="confirm" type="password" required autocomplete="new-password" minlength="8" />
		</label>

		<button type="submit">Create administrator</button>
		<p class="hint">At least 8 characters. Everything stays on this machine.</p>
	</form>
</AuthShell>

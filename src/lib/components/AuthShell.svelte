<script lang="ts">
	import type { Snippet } from 'svelte';
	import Logo from './Logo.svelte';

	type Props = { heading: string; sub?: string; children: Snippet };
	const { heading, sub, children }: Props = $props();
</script>

<div class="auth">
	<div class="card">
		<div class="brand"><Logo /></div>
		<h1>{heading}</h1>
		{#if sub}<p class="sub">{sub}</p>{/if}
		{@render children()}
	</div>
</div>

<style>
	.auth {
		display: grid;
		place-items: center;
		min-height: 100vh;
		padding: 24px;
	}

	.card {
		width: 100%;
		max-width: 420px;
		padding: 32px;
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		background: var(--bg);
	}

	.brand {
		display: flex;
		justify-content: center;
		margin-bottom: 8px;
	}

	h1 {
		font-size: 24px;
		text-align: center;
		margin-bottom: 8px;
	}

	.sub {
		margin: 0 0 24px;
		color: var(--text-dim);
		text-align: center;
		font-size: 14px;
	}

	.card :global(form) {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.card :global(label) {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 13px;
		color: var(--text-dim);
	}

	.card :global(input) {
		height: 44px;
		padding: 0 12px;
		border: 1px solid var(--input-border);
		border-radius: var(--radius-sm);
		background: var(--input-bg);
		font-size: 15px;
	}

	.card :global(input:focus) {
		outline: none;
		border-color: var(--accent-blue);
	}

	.card :global(button[type='submit']) {
		height: 44px;
		border-radius: 22px;
		background: var(--accent-blue);
		color: #fff;
		font-size: 15px;
		font-weight: 500;
	}

	.card :global(.form-error) {
		padding: 10px 12px;
		border-radius: var(--radius-sm);
		background: rgba(255, 0, 51, 0.12);
		color: #ff6b81;
		font-size: 13px;
	}

	.card :global(.hint) {
		color: var(--text-faint);
		font-size: 12px;
		text-align: center;
	}
</style>

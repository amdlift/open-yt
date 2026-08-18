<script lang="ts">
	import { fly } from 'svelte/transition';
	import { toasts } from '$lib/stores/toasts.svelte';
</script>

<div class="host" aria-live="polite">
	{#each toasts.items as toast (toast.id)}
		<div class="toast" transition:fly={{ y: 20, duration: 150 }}>
			<span>{toast.message}</span>
			<button type="button" onclick={() => toasts.dismiss(toast.id)}>Dismiss</button>
		</div>
	{/each}
</div>

<style>
	.host {
		position: fixed;
		left: 24px;
		bottom: 24px;
		z-index: 90;
		display: flex;
		flex-direction: column;
		gap: 8px;
		pointer-events: none;
	}

	.toast {
		display: flex;
		align-items: center;
		gap: 24px;
		min-width: 280px;
		max-width: 420px;
		padding: 12px 16px;
		border-radius: var(--radius-sm);
		background: #f1f1f1;
		color: #0f0f0f;
		font-size: 14px;
		box-shadow: var(--shadow-menu);
		pointer-events: auto;
	}

	button {
		margin-left: auto;
		color: #065fd4;
		font-weight: 500;
		text-transform: uppercase;
		font-size: 13px;
	}
</style>

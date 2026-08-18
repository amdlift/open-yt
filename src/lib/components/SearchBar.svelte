<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Icon from './Icon.svelte';

	type Props = { autofocus?: boolean };
	const { autofocus = false }: Props = $props();

	let query = $state(page.url.searchParams.get('search_query') ?? '');
	let suggestions = $state<string[]>([]);
	let showSuggestions = $state(false);
	let activeIndex = $state(-1);
	let input = $state<HTMLInputElement | null>(null);
	let debounce: ReturnType<typeof setTimeout>;

	$effect(() => {
		const fromUrl = page.url.searchParams.get('search_query') ?? '';
		if (page.url.pathname === '/results') query = fromUrl;
	});

	$effect(() => {
		if (autofocus) input?.focus();
	});

	function submit(event?: SubmitEvent) {
		event?.preventDefault();
		const term = query.trim();
		if (!term) return;
		showSuggestions = false;
		input?.blur();
		void goto(`/results?search_query=${encodeURIComponent(term)}`);
	}

	function onInput() {
		activeIndex = -1;
		clearTimeout(debounce);
		const term = query.trim();
		if (term.length < 2) {
			suggestions = [];
			return;
		}
		debounce = setTimeout(async () => {
			const res = await fetch(`/api/suggest?q=${encodeURIComponent(term)}`);
			if (!res.ok) return;
			suggestions = (await res.json()) as string[];
			showSuggestions = suggestions.length > 0;
		}, 150);
	}

	function pick(term: string) {
		query = term;
		submit();
	}

	function onKeydown(event: KeyboardEvent) {
		if (!showSuggestions || suggestions.length === 0) return;
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			activeIndex = (activeIndex + 1) % suggestions.length;
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			activeIndex = activeIndex <= 0 ? suggestions.length - 1 : activeIndex - 1;
		} else if (event.key === 'Enter' && activeIndex >= 0) {
			event.preventDefault();
			pick(suggestions[activeIndex]);
		} else if (event.key === 'Escape') {
			showSuggestions = false;
		}
	}
</script>

<svelte:window
	onkeydown={(event) => {
		const target = event.target as HTMLElement | null;
		const typing = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
		if (event.key === '/' && !typing) {
			event.preventDefault();
			input?.focus();
		}
	}}
/>

<form class="search" onsubmit={submit} role="search">
	<div class="field">
		<input
			bind:this={input}
			bind:value={query}
			oninput={onInput}
			onkeydown={onKeydown}
			onfocus={() => (showSuggestions = suggestions.length > 0)}
			onblur={() => setTimeout(() => (showSuggestions = false), 120)}
			type="text"
			name="search_query"
			placeholder="Search"
			autocomplete="off"
			aria-label="Search"
		/>

		{#if query}
			<button
				class="clear"
				type="button"
				aria-label="Clear search"
				onclick={() => {
					query = '';
					suggestions = [];
					input?.focus();
				}}
			>
				<Icon name="close" size={24} />
			</button>
		{/if}

		{#if showSuggestions}
			<ul class="suggestions">
				{#each suggestions as suggestion, index (suggestion)}
					<li>
						<button
							type="button"
							class:active={index === activeIndex}
							onmousedown={() => pick(suggestion)}
						>
							<Icon name="search" size={20} />
							<span>{suggestion}</span>
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</div>

	<button class="go" type="submit" aria-label="Search">
		<Icon name="search" size={24} />
	</button>
</form>

<style>
	.search {
		display: flex;
		flex: 1;
		max-width: 640px;
		margin: 0 auto;
	}

	.field {
		position: relative;
		display: flex;
		align-items: center;
		flex: 1;
		height: 40px;
		padding-left: 16px;
		border: 1px solid var(--input-border);
		border-right: 0;
		border-radius: 40px 0 0 40px;
		background: var(--input-bg);
	}

	.field:focus-within {
		border-color: var(--accent-blue);
	}

	input {
		flex: 1;
		min-width: 0;
		height: 100%;
		border: 0;
		outline: none;
		background: transparent;
		font-size: 16px;
	}

	input::placeholder {
		color: var(--text-faint);
	}

	.clear {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		color: var(--text-dim);
	}

	.go {
		display: grid;
		place-items: center;
		width: 64px;
		height: 40px;
		border: 1px solid var(--input-border);
		border-radius: 0 40px 40px 0;
		background: var(--search-btn-bg);
		color: var(--text);
	}

	.go:hover {
		background: var(--surface-hover);
	}

	.suggestions {
		position: absolute;
		top: calc(100% + 4px);
		left: -17px;
		right: -64px;
		z-index: 60;
		padding: 8px 0;
		border-radius: var(--radius-md);
		background: var(--bg-masthead);
		box-shadow: var(--shadow-menu);
		overflow: hidden;
	}

	.suggestions button {
		display: flex;
		align-items: center;
		gap: 16px;
		width: 100%;
		padding: 6px 16px;
		text-align: left;
		font-size: 16px;
		color: var(--text);
	}

	.suggestions button:hover,
	.suggestions button.active {
		background: var(--surface-hover);
	}

	.suggestions span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	@media (max-width: 656px) {
		.search {
			max-width: none;
		}
	}
</style>

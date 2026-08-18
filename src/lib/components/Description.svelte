<script lang="ts">
	import { formatDuration, formatViews, timeAgo, timecodeToSeconds } from '$lib/format';
	import type { ChapterData } from '$lib/types';

	type Props = {
		description: string | null;
		viewCount: number | null;
		uploadDate: string | null;
		chapters?: ChapterData[];
		footnote?: string;
	};

	const { description, viewCount, uploadDate, chapters = [], footnote = '' }: Props = $props();

	let expanded = $state(false);

	type Token = { text: string; href?: string; seconds?: number };

	/**
	 * YouTube descriptions are plain text; linkify urls and turn timecodes into seek links
	 * without ever injecting the raw string as HTML.
	 */
	const tokens = $derived.by((): Token[] => {
		if (!description) return [];
		const pattern = /(https?:\/\/[^\s<]+)|(\b\d{1,2}:\d{2}(?::\d{2})?\b)/g;
		const out: Token[] = [];
		let cursor = 0;

		for (const match of description.matchAll(pattern)) {
			const index = match.index ?? 0;
			if (index > cursor) out.push({ text: description.slice(cursor, index) });
			if (match[1]) out.push({ text: match[1], href: match[1] });
			else if (match[2]) out.push({ text: match[2], seconds: timecodeToSeconds(match[2]) ?? 0 });
			cursor = index + match[0].length;
		}

		if (cursor < description.length) out.push({ text: description.slice(cursor) });
		return out;
	});

	function seekTo(seconds: number) {
		const media = document.querySelector('video');
		if (!media) return;
		media.currentTime = seconds;
		void media.play();
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	const header = $derived([formatViews(viewCount), timeAgo(uploadDate)].filter(Boolean).join('  '));
</script>

<div class="description" class:expanded>
	<div class="head">
		<strong>{header}</strong>
		{#if footnote}<span class="footnote">{footnote}</span>{/if}
	</div>

	{#if expanded && chapters.length > 0}
		<div class="chapters">
			<h3>Chapters</h3>
			<ul>
				{#each chapters as chapter (chapter.startTime)}
					<li>
						<button type="button" onclick={() => seekTo(chapter.startTime)}>
							<span class="stamp">{formatDuration(chapter.startTime)}</span>
							<span>{chapter.title}</span>
						</button>
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	<div class="body" class:clamped={!expanded}>
		{#each tokens as token, index (index)}
			{#if token.href}
				<a href={token.href} target="_blank" rel="noopener noreferrer nofollow">{token.text}</a>
			{:else if token.seconds !== undefined}
				<button class="stamp-link" type="button" onclick={() => seekTo(token.seconds!)}>
					{token.text}
				</button>
			{:else}{token.text}{/if}
		{/each}
	</div>

	{#if description && description.length > 240}
		<button class="toggle" type="button" onclick={() => (expanded = !expanded)}>
			{expanded ? 'Show less' : '…more'}
		</button>
	{/if}
</div>

<style>
	.description {
		padding: 12px;
		border-radius: var(--radius-md);
		background: var(--surface);
		font-size: 14px;
		line-height: 20px;
	}

	.description:not(.expanded):hover {
		background: var(--surface-hover);
	}

	.head {
		display: flex;
		gap: 12px;
		align-items: baseline;
		margin-bottom: 8px;
	}

	.footnote {
		color: var(--text-dim);
		font-size: 12px;
	}

	.body {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.body.clamped {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
	}

	.body a {
		color: var(--accent-blue);
	}

	.stamp-link {
		color: var(--accent-blue);
		font: inherit;
	}

	.toggle {
		margin-top: 8px;
		font-weight: 500;
	}

	.chapters {
		margin-bottom: 16px;
	}

	.chapters h3 {
		font-size: 14px;
		margin-bottom: 8px;
	}

	.chapters li button {
		display: flex;
		gap: 12px;
		width: 100%;
		padding: 4px 0;
		text-align: left;
	}

	.chapters li button:hover .stamp {
		background: var(--surface-hover);
	}

	.stamp {
		flex: none;
		min-width: 52px;
		padding: 0 4px;
		border-radius: 4px;
		color: var(--accent-blue);
		font-variant-numeric: tabular-nums;
	}
</style>

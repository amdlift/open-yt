<script lang="ts">
	import Icon from './Icon.svelte';
	import { formatDuration } from '$lib/format';
	import { SPONSOR_LABELS } from '$lib/sponsor-labels';
	import {
		detectFullscreen,
		detectPip,
		enterFullscreen,
		exitFullscreen,
		isFullscreenActive,
		isPipActive,
		tapAction,
		togglePip
	} from '$lib/media-presentation';
	import { toasts } from '$lib/stores/toasts.svelte';
	import type { ChapterData, SponsorSegmentData } from '$lib/types';

	type Props = {
		videoId: number;
		/** Cache-busting token; pass the download timestamp so a requeue is picked up. */
		version?: number | null;
		title: string;
		hasSubtitles: boolean;
		startAt?: number;
		chapters?: ChapterData[];
		sponsorSegments?: SponsorSegmentData[];
		autoSkipSponsors?: boolean;
		theater?: boolean;
		onToggleTheater?: () => void;
		onProgress?: (positionS: number, durationS: number, ended: boolean) => void;
		onEnded?: () => void;
	};

	const {
		videoId,
		version = null,
		title,
		hasSubtitles,
		startAt = 0,
		chapters = [],
		sponsorSegments = [],
		autoSkipSponsors = false,
		theater = false,
		onToggleTheater,
		onProgress,
		onEnded
	}: Props = $props();

	let media = $state<HTMLVideoElement | null>(null);
	let shell = $state<HTMLDivElement | null>(null);

	let paused = $state(true);
	let currentTime = $state(0);
	let duration = $state(0);
	let volume = $state(1);
	let muted = $state(false);
	let buffered = $state(0);
	let rate = $state(1);
	let captionsOn = $state(false);
	let isFullscreen = $state(false);
	/** iPhone's native video fullscreen is invisible to document.fullscreenElement. */
	let iosVideoFullscreen = $state(false);
	let pipActive = $state(false);
	let canFullscreen = $state(true);
	let canPip = $state(false);
	let controlsVisible = $state(true);
	let settingsOpen = $state(false);
	let scrubbing = $state(false);
	let hoverTime = $state<number | null>(null);
	let skipNotice = $state<string | null>(null);
	let waiting = $state(false);

	let hideTimer: ReturnType<typeof setTimeout> | undefined;
	let lastReport = 0;
	let skipped = new Set<string>();

	/*
	 * The version token is what actually defeats a stale cache. Re-downloading a video at a
	 * higher quality changes the bytes but not the path, and an entry already stored under a long
	 * max-age stays "fresh" without ever asking the server again — so the old low-quality copy
	 * kept playing. A changed URL is a different cache entry.
	 */
	const streamUrl = $derived(
		version ? `/api/videos/${videoId}/stream?v=${version}` : `/api/videos/${videoId}/stream`
	);
	const progressPct = $derived(duration > 0 ? (currentTime / duration) * 100 : 0);
	const bufferedPct = $derived(duration > 0 ? (buffered / duration) * 100 : 0);
	const volumePct = $derived(muted ? 0 : volume * 100);

	const activeChapter = $derived(
		chapters.find((chapter) => currentTime >= chapter.startTime && currentTime < chapter.endTime) ??
			null
	);

	const volumeIcon = $derived(
		muted || volume === 0 ? 'volume-mute' : volume < 0.5 ? 'volume-low' : 'volume'
	);

	function togglePlay() {
		if (!media) return;
		if (media.paused) void media.play();
		else media.pause();
	}

	function seek(to: number) {
		if (!media || !Number.isFinite(to)) return;
		media.currentTime = Math.min(Math.max(0, to), duration || 0);
	}

	function nudge(by: number) {
		seek(currentTime + by);
		showControls();
	}

	function setVolume(next: number) {
		if (!media) return;
		const clamped = Math.min(1, Math.max(0, next));
		media.volume = clamped;
		media.muted = clamped === 0;
	}

	function onTimeUpdate() {
		if (!media) return;
		currentTime = media.currentTime;
		if (media.buffered.length > 0) buffered = media.buffered.end(media.buffered.length - 1);

		maybeSkipSponsor();

		const now = Date.now();
		if (now - lastReport > 5000 && duration > 0) {
			lastReport = now;
			onProgress?.(currentTime, duration, false);
		}
	}

	function maybeSkipSponsor() {
		if (!autoSkipSponsors) return;
		for (const segment of sponsorSegments) {
			const key = `${segment.category}:${segment.start}`;
			if (skipped.has(key)) continue;
			if (currentTime >= segment.start && currentTime < segment.end - 0.5) {
				skipped.add(key);
				seek(segment.end);
				skipNotice = `Skipped ${SPONSOR_LABELS[segment.category] ?? segment.category}`;
				setTimeout(() => (skipNotice = null), 3000);
				return;
			}
		}
	}

	function positionFromPointer(event: PointerEvent | MouseEvent, element: HTMLElement) {
		const rect = element.getBoundingClientRect();
		const ratio = (event.clientX - rect.left) / rect.width;
		return Math.min(1, Math.max(0, ratio)) * duration;
	}

	function onScrubStart(event: PointerEvent) {
		if (duration === 0) return;
		scrubbing = true;
		const bar = event.currentTarget as HTMLElement;
		bar.setPointerCapture(event.pointerId);
		seek(positionFromPointer(event, bar));
	}

	function onScrubMove(event: PointerEvent) {
		const bar = event.currentTarget as HTMLElement;
		hoverTime = positionFromPointer(event, bar);
		if (scrubbing) seek(hoverTime);
	}

	function onScrubEnd(event: PointerEvent) {
		scrubbing = false;
		const bar = event.currentTarget as HTMLElement;
		if (bar.hasPointerCapture(event.pointerId)) bar.releasePointerCapture(event.pointerId);
	}

	async function toggleFullscreen() {
		try {
			if (isFullscreenActive() || iosVideoFullscreen) await exitFullscreen();
			else await enterFullscreen({ shell, video: media });
		} catch (err) {
			// This used to be `void toggleFullscreen()` with no catch, so on iPhone — where the
			// element-level API rejects — the button looked simply broken.
			toasts.push(err instanceof Error ? err.message : 'Could not enter fullscreen.');
		}
	}

	async function pip() {
		try {
			await togglePip(media);
		} catch (err) {
			toasts.push(err instanceof Error ? err.message : 'Picture in Picture is unavailable.');
		}
	}

	function toggleCaptions() {
		if (!media) return;
		const track = media.textTracks[0];
		if (!track) return;
		captionsOn = track.mode !== 'showing';
		track.mode = captionsOn ? 'showing' : 'hidden';
	}

	/** Pointer type of the gesture in progress, captured where it is reliably reported. */
	let lastPointerType = $state('mouse');

	function onVideoTap() {
		switch (tapAction(lastPointerType, controlsVisible)) {
			case 'play':
				togglePlay();
				showControls();
				break;
			case 'show-controls':
				showControls();
				break;
			case 'hide-controls':
				clearTimeout(hideTimer);
				controlsVisible = false;
				break;
		}
	}

	function showControls() {
		controlsVisible = true;
		clearTimeout(hideTimer);
		if (!paused) hideTimer = setTimeout(() => (controlsVisible = settingsOpen), 3000);
	}

	function onKeydown(event: KeyboardEvent) {
		const target = event.target as HTMLElement | null;
		if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
		if (event.metaKey || event.ctrlKey || event.altKey) return;

		const key = event.key.toLowerCase();
		const handlers: Record<string, () => void> = {
			' ': togglePlay,
			k: togglePlay,
			j: () => nudge(-10),
			l: () => nudge(10),
			arrowleft: () => nudge(-5),
			arrowright: () => nudge(5),
			arrowup: () => setVolume(volume + 0.05),
			arrowdown: () => setVolume(volume - 0.05),
			m: () => media && (media.muted = !media.muted),
			f: () => void toggleFullscreen(),
			// YouTube uses `i` for its miniplayer; PiP is the closest equivalent here.
			i: () => canPip && void pip(),
			t: () => onToggleTheater?.(),
			c: toggleCaptions,
			home: () => seek(0),
			end: () => seek(duration)
		};

		if (/^[0-9]$/.test(key)) {
			event.preventDefault();
			seek((Number(key) / 10) * duration);
			showControls();
			return;
		}

		const handler = handlers[key];
		if (!handler) return;
		event.preventDefault();
		handler();
		showControls();
	}

	// Capabilities depend on the bound elements, so they are resolved once those exist rather
	// than at module scope.
	$effect(() => {
		if (!media) return;
		canFullscreen = detectFullscreen(document, shell, media) !== 'none';
		canPip = detectPip(document, media) !== 'none';
	});

	$effect(() => {
		const video = media;
		if (!video) return;

		const sync = () => {
			isFullscreen = isFullscreenActive() || iosVideoFullscreen;
			pipActive = isPipActive(video);
		};

		const onIosEnter = () => {
			iosVideoFullscreen = true;
			sync();
		};
		const onIosExit = () => {
			iosVideoFullscreen = false;
			sync();
		};

		// Chrome/Firefox fire fullscreenchange, older WebKit the prefixed form, and iPhone only
		// these two on the video itself.
		document.addEventListener('fullscreenchange', sync);
		document.addEventListener('webkitfullscreenchange', sync);
		video.addEventListener('webkitbeginfullscreen', onIosEnter);
		video.addEventListener('webkitendfullscreen', onIosExit);
		video.addEventListener('enterpictureinpicture', sync);
		video.addEventListener('leavepictureinpicture', sync);
		video.addEventListener('webkitpresentationmodechanged', sync);
		sync();

		return () => {
			document.removeEventListener('fullscreenchange', sync);
			document.removeEventListener('webkitfullscreenchange', sync);
			video.removeEventListener('webkitbeginfullscreen', onIosEnter);
			video.removeEventListener('webkitendfullscreen', onIosExit);
			video.removeEventListener('enterpictureinpicture', sync);
			video.removeEventListener('leavepictureinpicture', sync);
			video.removeEventListener('webkitpresentationmodechanged', sync);
		};
	});

	$effect(() => {
		const flush = () => {
			if (media && duration > 0) onProgress?.(media.currentTime, duration, media.ended);
		};
		window.addEventListener('pagehide', flush);
		return () => {
			window.removeEventListener('pagehide', flush);
			flush();
		};
	});
</script>

<svelte:window onkeydown={onKeydown} />

<div
	bind:this={shell}
	class="player"
	class:theater
	class:hide-cursor={!controlsVisible}
	role="region"
	aria-label="Video player"
	onpointermove={(event) => event.pointerType === 'mouse' && showControls()}
	onpointerleave={(event) => event.pointerType === 'mouse' && !paused && (controlsVisible = false)}
>
	<!-- svelte-ignore a11y_media_has_caption -->
	<video
		bind:this={media}
		bind:paused
		bind:duration
		bind:volume
		bind:muted
		src={streamUrl}
		preload="metadata"
		playsinline
		ontimeupdate={onTimeUpdate}
		onloadedmetadata={() => startAt > 0 && startAt < (media?.duration ?? 0) - 5 && seek(startAt)}
		onwaiting={() => (waiting = true)}
		onplaying={() => {
			waiting = false;
			showControls();
		}}
		onended={() => {
			onProgress?.(duration, duration, true);
			onEnded?.();
		}}
		onpointerdown={(event) => (lastPointerType = event.pointerType || 'mouse')}
		onclick={onVideoTap}
		ondblclick={() => lastPointerType === 'mouse' && void toggleFullscreen()}
	>
		{#if hasSubtitles}
			<track kind="subtitles" src="/api/videos/{videoId}/subtitles" srclang="en" label="English" />
		{/if}
	</video>

	{#if paused && currentTime === 0}
		<button class="big-play" type="button" onclick={togglePlay} aria-label="Play {title}">
			<Icon name="play" size={48} />
		</button>
	{/if}

	{#if waiting}
		<div class="spinner" aria-hidden="true"></div>
	{/if}

	{#if skipNotice}
		<div class="skip-notice">{skipNotice}</div>
	{/if}

	<div class="controls" class:visible={controlsVisible || paused}>
		<div
			class="scrubber"
			role="slider"
			tabindex="0"
			aria-label="Seek"
			aria-valuemin="0"
			aria-valuemax={duration}
			aria-valuenow={currentTime}
			onpointerdown={onScrubStart}
			onpointermove={onScrubMove}
			onpointerup={onScrubEnd}
			onpointerleave={() => (hoverTime = null)}
		>
			<div class="bar">
				<div class="bar-buffered" style="width: {bufferedPct}%"></div>
				<div class="bar-played" style="width: {progressPct}%"></div>

				{#each sponsorSegments as segment (segment.start)}
					<div
						class="segment"
						style="left: {(segment.start / (duration || 1)) * 100}%; width: {((segment.end -
							segment.start) /
							(duration || 1)) *
							100}%"
						title={SPONSOR_LABELS[segment.category] ?? segment.category}
					></div>
				{/each}

				{#each chapters.slice(1) as chapter (chapter.startTime)}
					<div
						class="chapter-tick"
						style="left: {(chapter.startTime / (duration || 1)) * 100}%"
					></div>
				{/each}

				<div class="handle" style="left: {progressPct}%"></div>
			</div>

			{#if hoverTime !== null}
				<div class="tooltip" style="left: {(hoverTime / (duration || 1)) * 100}%">
					{formatDuration(hoverTime)}
				</div>
			{/if}
		</div>

		<div class="bottom">
			<button class="ctl" type="button" onclick={togglePlay} aria-label={paused ? 'Play' : 'Pause'}>
				<Icon name={paused ? 'play' : 'pause'} size={24} />
			</button>

			<div class="volume">
				<button
					class="ctl"
					type="button"
					onclick={() => media && (media.muted = !media.muted)}
					aria-label={muted ? 'Unmute' : 'Mute'}
				>
					<Icon name={volumeIcon} size={24} />
				</button>
				<input
					class="volume-slider"
					type="range"
					min="0"
					max="100"
					value={volumePct}
					aria-label="Volume"
					oninput={(event) => setVolume(Number(event.currentTarget.value) / 100)}
				/>
			</div>

			<span class="time">{formatDuration(currentTime)} / {formatDuration(duration)}</span>

			{#if activeChapter}
				<span class="chapter-name">{activeChapter.title}</span>
			{/if}

			<div class="spacer"></div>

			{#if hasSubtitles}
				<button
					class="ctl"
					class:on={captionsOn}
					type="button"
					onclick={toggleCaptions}
					aria-label="Subtitles"
				>
					<Icon name="captions" size={24} />
				</button>
			{/if}

			<div class="settings">
				<button
					class="ctl"
					type="button"
					onclick={() => (settingsOpen = !settingsOpen)}
					aria-label="Playback settings"
					aria-expanded={settingsOpen}
				>
					<Icon name="settings" size={24} />
				</button>

				{#if settingsOpen}
					<div class="settings-panel">
						<div class="settings-label">Playback speed</div>
						{#each [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as speed (speed)}
							<button
								class="settings-item"
								type="button"
								onclick={() => {
									rate = speed;
									if (media) media.playbackRate = speed;
									settingsOpen = false;
								}}
							>
								<span class="tick">{rate === speed ? '✓' : ''}</span>
								{speed === 1 ? 'Normal' : `${speed}×`}
							</button>
						{/each}
					</div>
				{/if}
			</div>

			{#if canPip}
				<button
					class="ctl"
					class:on={pipActive}
					type="button"
					onclick={() => void pip()}
					aria-label={pipActive ? 'Exit Picture in Picture' : 'Picture in Picture'}
					aria-pressed={pipActive}
				>
					<Icon name="picture-in-picture" size={24} />
				</button>
			{/if}

			{#if onToggleTheater}
				<button class="ctl" type="button" onclick={onToggleTheater} aria-label="Theater mode">
					<Icon name="theater" size={24} />
				</button>
			{/if}

			{#if canFullscreen}
				<button
					class="ctl"
					type="button"
					onclick={() => void toggleFullscreen()}
					aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
				>
					<Icon name={isFullscreen ? 'fullscreen-exit' : 'fullscreen'} size={24} />
				</button>
			{/if}
		</div>
	</div>
</div>

<style>
	.player {
		position: relative;
		width: 100%;
		aspect-ratio: 16 / 9;
		border-radius: var(--radius-md);
		overflow: hidden;
		background: #000;
	}

	.player:fullscreen {
		border-radius: 0;
		aspect-ratio: auto;
		height: 100%;
	}

	.player.hide-cursor {
		cursor: none;
	}

	video {
		width: 100%;
		height: 100%;
		display: block;
		background: #000;
	}

	.big-play {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		color: #fff;
	}

	.big-play :global(svg) {
		width: 68px;
		height: 68px;
		padding: 16px;
		border-radius: 50%;
		background: rgba(0, 0, 0, 0.6);
	}

	.spinner {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 48px;
		height: 48px;
		margin: -24px 0 0 -24px;
		border: 3px solid rgba(255, 255, 255, 0.25);
		border-top-color: #fff;
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}

	.skip-notice {
		position: absolute;
		left: 16px;
		bottom: 76px;
		padding: 8px 12px;
		border-radius: var(--radius-sm);
		background: rgba(0, 0, 0, 0.8);
		color: #fff;
		font-size: 13px;
	}

	.controls {
		position: absolute;
		inset: auto 0 0 0;
		padding: 0 12px 8px;
		background: linear-gradient(to top, rgba(0, 0, 0, 0.75), transparent);
		color: #fff;
		opacity: 0;
		transition: opacity 0.15s;
	}

	.controls.visible {
		opacity: 1;
	}

	.scrubber {
		position: relative;
		height: 20px;
		display: flex;
		align-items: center;
		cursor: pointer;
		touch-action: none;
	}

	.bar {
		position: relative;
		width: 100%;
		height: 3px;
		background: rgba(255, 255, 255, 0.3);
		transition: height 0.1s;
	}

	.scrubber:hover .bar {
		height: 5px;
	}

	.bar-buffered,
	.bar-played {
		position: absolute;
		inset: 0 auto 0 0;
	}

	.bar-buffered {
		background: rgba(255, 255, 255, 0.45);
	}

	.bar-played {
		background: var(--brand);
	}

	.segment {
		position: absolute;
		top: 0;
		bottom: 0;
		background: #00d400;
		opacity: 0.85;
	}

	.chapter-tick {
		position: absolute;
		top: -1px;
		bottom: -1px;
		width: 2px;
		background: rgba(0, 0, 0, 0.7);
	}

	.handle {
		position: absolute;
		top: 50%;
		width: 13px;
		height: 13px;
		margin: -6.5px 0 0 -6.5px;
		border-radius: 50%;
		background: var(--brand);
		transform: scale(0);
		transition: transform 0.1s;
	}

	.scrubber:hover .handle {
		transform: scale(1);
	}

	.tooltip {
		position: absolute;
		bottom: 22px;
		transform: translateX(-50%);
		padding: 2px 6px;
		border-radius: 4px;
		background: rgba(0, 0, 0, 0.85);
		font-size: 12px;
		pointer-events: none;
	}

	.bottom {
		display: flex;
		align-items: center;
		gap: 4px;
		height: 44px;
	}

	.ctl {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		color: #fff;
		opacity: 0.9;
	}

	.ctl:hover {
		opacity: 1;
	}

	.ctl.on {
		border-bottom: 3px solid #fff;
		border-radius: 0;
	}

	.volume {
		display: flex;
		align-items: center;
	}

	.volume-slider {
		width: 0;
		opacity: 0;
		transition:
			width 0.15s,
			opacity 0.15s;
		accent-color: #fff;
	}

	.volume:hover .volume-slider,
	.volume-slider:focus-visible {
		width: 70px;
		opacity: 1;
		margin-right: 8px;
	}

	@media (pointer: coarse) {
		.ctl {
			width: 44px;
			height: 44px;
		}

		/* Widen the grab strip without thickening the visible bar. */
		.scrubber {
			height: 28px;
		}

		.handle {
			transform: scale(1);
			width: 15px;
			height: 15px;
			margin: -7.5px 0 0 -7.5px;
		}

		/* Hardware buttons own volume on a phone; keep only the mute toggle. */
		.volume-slider,
		.volume:hover .volume-slider {
			display: none;
		}
	}

	.time {
		padding: 0 8px;
		font-size: 13px;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.chapter-name {
		font-size: 13px;
		color: rgba(255, 255, 255, 0.75);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		max-width: 220px;
	}

	.spacer {
		flex: 1;
	}

	.settings {
		position: relative;
	}

	.settings-panel {
		position: absolute;
		right: 0;
		bottom: 48px;
		min-width: 180px;
		padding: 8px 0;
		border-radius: var(--radius-md);
		background: rgba(28, 28, 28, 0.95);
		font-size: 13px;
	}

	.settings-label {
		padding: 4px 16px 8px;
		color: rgba(255, 255, 255, 0.6);
		text-transform: uppercase;
		font-size: 11px;
		letter-spacing: 0.5px;
	}

	.settings-item {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		padding: 6px 16px;
		color: #fff;
		text-align: left;
	}

	.settings-item:hover {
		background: rgba(255, 255, 255, 0.15);
	}

	.tick {
		width: 14px;
		display: inline-block;
	}
</style>

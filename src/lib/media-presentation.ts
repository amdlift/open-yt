export type FullscreenMode =
	/** Fullscreen API on the player shell — Chrome, Firefox, desktop Safari. */
	| 'standard'
	/** Prefixed Fullscreen API on the shell — older WebKit. */
	| 'webkit-element'
	/** Only the video element can go fullscreen — iPhone Safari. */
	| 'webkit-video'
	| 'none';

export type PipMode = 'standard' | 'webkit' | 'none';

type ElementLike = { requestFullscreen?: unknown; webkitRequestFullscreen?: unknown };

type VideoLike = ElementLike & {
	webkitEnterFullscreen?: unknown;
	webkitSupportsPresentationMode?: unknown;
	webkitSetPresentationMode?: unknown;
	requestPictureInPicture?: unknown;
	disablePictureInPicture?: boolean;
};

type DocLike = {
	fullscreenEnabled?: boolean;
	webkitFullscreenEnabled?: boolean;
	pictureInPictureEnabled?: boolean;
};

const callable = (value: unknown) => typeof value === 'function';

/**
 * iPhone Safari implements none of the element-level Fullscreen API — the only way in is
 * HTMLVideoElement.webkitEnterFullscreen. Detecting that here keeps the branching out of the
 * player component, which previously called requestFullscreen unconditionally and silently
 * swallowed the rejection.
 */
export function detectFullscreen(
	doc: DocLike | null | undefined,
	shell: ElementLike | null | undefined,
	video: VideoLike | null | undefined
): FullscreenMode {
	if (doc?.fullscreenEnabled !== false && callable(shell?.requestFullscreen)) return 'standard';
	if (doc?.webkitFullscreenEnabled !== false && callable(shell?.webkitRequestFullscreen)) {
		return 'webkit-element';
	}
	if (callable(video?.webkitEnterFullscreen)) return 'webkit-video';
	return 'none';
}

export function detectPip(
	doc: DocLike | null | undefined,
	video: VideoLike | null | undefined
): PipMode {
	if (!video || video.disablePictureInPicture === true) return 'none';

	if (doc?.pictureInPictureEnabled === true && callable(video.requestPictureInPicture)) {
		return 'standard';
	}
	// Safari exposes presentation modes instead; the support flag is a function, not a boolean.
	if (callable(video.webkitSetPresentationMode) && callable(video.webkitSupportsPresentationMode)) {
		const supports = video.webkitSupportsPresentationMode as (mode: string) => boolean;
		try {
			if (supports('picture-in-picture')) return 'webkit';
		} catch {
			return 'none';
		}
	}
	return 'none';
}

export type TapAction = 'play' | 'show-controls' | 'hide-controls';

/**
 * A mouse click on the video means play/pause, as on desktop YouTube. A tap means "show me the
 * controls" — the mobile app never pauses on a tap, and pausing was what made this feel broken on
 * a phone. Pointer type comes from a tracked pointerdown rather than the click event, because
 * click is a PointerEvent in Chrome and Safari but a plain MouseEvent in Firefox.
 */
export function tapAction(pointerType: string, controlsVisible: boolean): TapAction {
	if (pointerType === 'touch' || pointerType === 'pen') {
		return controlsVisible ? 'hide-controls' : 'show-controls';
	}
	return 'play';
}

type FullscreenTargets = { shell: HTMLElement | null; video: HTMLVideoElement | null };

export function isFullscreenActive(): boolean {
	const doc = document as Document & { webkitFullscreenElement?: Element | null };
	return Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement);
}

export async function enterFullscreen({ shell, video }: FullscreenTargets) {
	const mode = detectFullscreen(document, shell, video);

	if (mode === 'standard' && shell) await shell.requestFullscreen();
	else if (mode === 'webkit-element' && shell) {
		await (
			shell as HTMLElement & { webkitRequestFullscreen(): Promise<void> | void }
		).webkitRequestFullscreen();
	} else if (mode === 'webkit-video' && video) {
		(video as HTMLVideoElement & { webkitEnterFullscreen(): void }).webkitEnterFullscreen();
	} else {
		throw new Error('Fullscreen is not available in this browser.');
	}

	// Android honours this and it makes landscape video usable; iOS ignores it. Either way a
	// rejection here must not surface as a failed fullscreen.
	try {
		await (screen.orientation as ScreenOrientation & { lock?(o: string): Promise<void> }).lock?.(
			'landscape'
		);
	} catch {
		/* orientation lock is a nicety, not a requirement */
	}
}

export async function exitFullscreen() {
	const doc = document as Document & {
		webkitExitFullscreen?: () => Promise<void> | void;
		webkitFullscreenElement?: Element | null;
	};

	try {
		screen.orientation.unlock?.();
	} catch {
		/* see enterFullscreen */
	}

	if (doc.fullscreenElement && doc.exitFullscreen) await doc.exitFullscreen();
	else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen)
		await doc.webkitExitFullscreen();
}

export function isPipActive(video: HTMLVideoElement | null): boolean {
	if (!video) return false;
	if (document.pictureInPictureElement === video) return true;
	const webkit = video as HTMLVideoElement & { webkitPresentationMode?: string };
	return webkit.webkitPresentationMode === 'picture-in-picture';
}

export async function togglePip(video: HTMLVideoElement | null) {
	if (!video) return;
	const mode = detectPip(document, video);

	if (mode === 'standard') {
		if (document.pictureInPictureElement === video) await document.exitPictureInPicture();
		else await video.requestPictureInPicture();
		return;
	}

	if (mode === 'webkit') {
		const webkit = video as HTMLVideoElement & {
			webkitPresentationMode?: string;
			webkitSetPresentationMode(mode: string): void;
		};
		const active = webkit.webkitPresentationMode === 'picture-in-picture';
		webkit.webkitSetPresentationMode(active ? 'inline' : 'picture-in-picture');
		return;
	}

	throw new Error('Picture in Picture is not available in this browser.');
}

import { describe, expect, it } from 'vitest';
import { detectFullscreen, detectPip, tapAction } from './media-presentation';

describe('tapAction', () => {
	it('plays and pauses on a mouse click, as on desktop', () => {
		expect(tapAction('mouse', false)).toBe('play');
		expect(tapAction('mouse', true)).toBe('play');
	});

	/** The reported bug: a tap used to pause instead of revealing the controls. */
	it('reveals the controls on a tap instead of pausing', () => {
		expect(tapAction('touch', false)).toBe('show-controls');
		expect(tapAction('pen', false)).toBe('show-controls');
	});

	it('hides the controls when they are already up', () => {
		expect(tapAction('touch', true)).toBe('hide-controls');
		expect(tapAction('pen', true)).toBe('hide-controls');
	});

	it('treats an unknown pointer type as a mouse', () => {
		expect(tapAction('', false)).toBe('play');
		expect(tapAction('unknown', true)).toBe('play');
	});
});

const noop = () => {};

describe('detectFullscreen', () => {
	it('prefers the standard API on the shell', () => {
		const shell = { requestFullscreen: noop, webkitRequestFullscreen: noop };
		const video = { webkitEnterFullscreen: noop };
		expect(detectFullscreen({ fullscreenEnabled: true }, shell, video)).toBe('standard');
	});

	it('falls back to the prefixed element API', () => {
		const shell = { webkitRequestFullscreen: noop };
		expect(detectFullscreen({ webkitFullscreenEnabled: true }, shell, null)).toBe('webkit-element');
	});

	/** The reported bug: iPhone Safari only lets the video element go fullscreen. */
	it('falls back to the video element on iPhone Safari', () => {
		const shell = {};
		const video = { webkitEnterFullscreen: noop };
		expect(detectFullscreen({}, shell, video)).toBe('webkit-video');
	});

	it('reports none when nothing is available', () => {
		expect(detectFullscreen({}, {}, {})).toBe('none');
		expect(detectFullscreen(null, null, null)).toBe('none');
	});

	it('respects a document that disables fullscreen', () => {
		const shell = { requestFullscreen: noop };
		expect(detectFullscreen({ fullscreenEnabled: false }, shell, null)).toBe('none');
	});

	it('still finds the video path when the document disables element fullscreen', () => {
		const shell = { requestFullscreen: noop };
		const video = { webkitEnterFullscreen: noop };
		expect(detectFullscreen({ fullscreenEnabled: false }, shell, video)).toBe('webkit-video');
	});
});

describe('detectPip', () => {
	it('uses the standard API when the document enables it', () => {
		const video = { requestPictureInPicture: noop };
		expect(detectPip({ pictureInPictureEnabled: true }, video)).toBe('standard');
	});

	it('uses the webkit presentation mode when supported', () => {
		const video = {
			webkitSetPresentationMode: noop,
			webkitSupportsPresentationMode: (mode: string) => mode === 'picture-in-picture'
		};
		expect(detectPip({}, video)).toBe('webkit');
	});

	it('reports none when webkit does not support the mode', () => {
		const video = {
			webkitSetPresentationMode: noop,
			webkitSupportsPresentationMode: () => false
		};
		expect(detectPip({}, video)).toBe('none');
	});

	it('honours disablePictureInPicture', () => {
		const video = { requestPictureInPicture: noop, disablePictureInPicture: true };
		expect(detectPip({ pictureInPictureEnabled: true }, video)).toBe('none');
	});

	it('reports none when the document has PiP switched off', () => {
		const video = { requestPictureInPicture: noop };
		expect(detectPip({ pictureInPictureEnabled: false }, video)).toBe('none');
	});

	it('reports none without a video element', () => {
		expect(detectPip({ pictureInPictureEnabled: true }, null)).toBe('none');
	});

	it('survives a support probe that throws', () => {
		const video = {
			webkitSetPresentationMode: noop,
			webkitSupportsPresentationMode: () => {
				throw new Error('nope');
			}
		};
		expect(detectPip({}, video)).toBe('none');
	});
});

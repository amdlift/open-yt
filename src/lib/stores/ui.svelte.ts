import { browser } from '$app/environment';

const STORAGE_KEY = 'openyt_guide_open';

/** Keep in step with the 656px breakpoint the component stylesheets use. */
export const PHONE_MAX = 656;
const GUIDE_MIN = 1000;

class Ui {
	guideOpen = $state(true);
	overlayOpen = $state(false);
	/** Too narrow for the guide: it becomes a drawer. */
	narrow = $state(false);
	/** Phone-sized: bottom navigation replaces the guide, controls grow for touch. */
	phone = $state(false);

	constructor() {
		if (!browser) return;
		this.guideOpen = localStorage.getItem(STORAGE_KEY) !== '0';
	}

	toggleGuide() {
		if (this.narrow) {
			this.overlayOpen = !this.overlayOpen;
			return;
		}
		this.guideOpen = !this.guideOpen;
		if (browser) localStorage.setItem(STORAGE_KEY, this.guideOpen ? '1' : '0');
	}

	closeOverlay() {
		this.overlayOpen = false;
	}

	measure(width: number) {
		this.narrow = width < GUIDE_MIN;
		this.phone = width <= PHONE_MAX;
		if (!this.narrow) this.overlayOpen = false;
	}
}

export const ui = new Ui();

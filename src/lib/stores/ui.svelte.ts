import { browser } from '$app/environment';

const STORAGE_KEY = 'openyt_guide_open';

class Ui {
	guideOpen = $state(true);
	overlayOpen = $state(false);
	narrow = $state(false);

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

	setNarrow(narrow: boolean) {
		this.narrow = narrow;
		if (!narrow) this.overlayOpen = false;
	}
}

export const ui = new Ui();

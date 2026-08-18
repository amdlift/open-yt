import { fail } from '@sveltejs/kit';
import { existsSync } from 'node:fs';
import { requireAdmin } from '$lib/server/auth';
import { COOKIES_PATH, DATA_DIR } from '$lib/server/paths';
import {
	getSettings,
	QUALITIES,
	SPONSORBLOCK_CATEGORIES,
	updateSettings
} from '$lib/server/settings';
import { wake } from '$lib/server/queue';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	return {
		title: 'Settings — admin',
		settings: getSettings(),
		qualities: QUALITIES,
		sponsorCategories: SPONSORBLOCK_CATEGORIES,
		dataDir: DATA_DIR,
		cookiesPresent: existsSync(COOKIES_PATH),
		cookiesPath: COOKIES_PATH
	};
};

export const actions: Actions = {
	default: async ({ locals, request }) => {
		requireAdmin(locals);
		const form = await request.formData();

		const quality = String(form.get('defaultQuality') ?? '');
		const retentionRaw = String(form.get('defaultRetentionDays') ?? '');
		const instanceName = String(form.get('instanceName') ?? '').trim();

		if (!instanceName || instanceName.length > 40) {
			return fail(400, { error: 'Instance name must be 1–40 characters.' });
		}
		if (!(QUALITIES as readonly string[]).includes(quality)) {
			return fail(400, { error: 'Pick a valid default quality.' });
		}

		const numeric = (key: string, min: number, max: number, fallback: number) => {
			const value = Number(form.get(key));
			if (!Number.isFinite(value)) return fallback;
			return Math.min(max, Math.max(min, Math.round(value)));
		};

		updateSettings({
			instanceName,
			defaultQuality: quality,
			defaultRetentionDays: retentionRaw === 'forever' ? null : Number(retentionRaw),
			defaultBackfillDays: numeric('defaultBackfillDays', 1, 3650, 30),
			syncIntervalMinutes: numeric('syncIntervalMinutes', 15, 10080, 360),
			maxConcurrentDownloads: numeric('maxConcurrentDownloads', 1, 8, 2),
			rateLimitKbps: numeric('rateLimitKbps', 0, 1_000_000, 0),
			playerClients: String(form.get('playerClients') ?? '').trim(),
			downloadSubtitles: form.get('downloadSubtitles') === 'on',
			subtitleLangs: String(form.get('subtitleLangs') ?? 'en.*').trim() || 'en.*',
			autoSkipSponsors: form.get('autoSkipSponsors') === 'on',
			sponsorblockCategories: SPONSORBLOCK_CATEGORIES.filter(
				(category) => form.get(`sponsor_${category}`) === 'on'
			),
			useCookies: form.get('useCookies') === 'on',
			registrationOpen: form.get('registrationOpen') === 'on'
		});

		// A higher concurrency limit should take effect without waiting for the next tick.
		wake();

		return { saved: true };
	}
};

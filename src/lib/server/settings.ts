import { db } from './db';
import { settings } from './db/schema';

export type AppSettings = {
	defaultQuality: string;
	defaultRetentionDays: number | null;
	defaultBackfillDays: number;
	syncIntervalMinutes: number;
	maxConcurrentDownloads: number;
	sponsorblockCategories: string[];
	autoSkipSponsors: boolean;
	downloadSubtitles: boolean;
	subtitleLangs: string;
	useCookies: boolean;
	registrationOpen: boolean;
	instanceName: string;
	rateLimitKbps: number;
	playerClients: string;
};

export const DEFAULT_SETTINGS: AppSettings = {
	defaultQuality: '1080p',
	defaultRetentionDays: 30,
	defaultBackfillDays: 30,
	syncIntervalMinutes: 360,
	maxConcurrentDownloads: 2,
	sponsorblockCategories: ['sponsor', 'selfpromo', 'interaction'],
	autoSkipSponsors: false,
	downloadSubtitles: true,
	subtitleLangs: 'en.*',
	useCookies: false,
	registrationOpen: false,
	instanceName: 'open-yt',
	rateLimitKbps: 0,
	// yt-dlp tries these YouTube clients in order. The first one that yields formats wins, and
	// YouTube periodically breaks whichever is listed first — hence a setting, not a constant.
	playerClients: 'android,web_safari'
};

export const QUALITIES = ['2160p', '1440p', '1080p', '720p', '480p', '360p', 'audio'] as const;
export type Quality = (typeof QUALITIES)[number];

export const SPONSORBLOCK_CATEGORIES = [
	'sponsor',
	'selfpromo',
	'interaction',
	'intro',
	'outro',
	'preview',
	'music_offtopic',
	'filler'
] as const;

export function getSettings(): AppSettings {
	const rows = db.select().from(settings).all();
	const stored = new Map(rows.map((r) => [r.key, r.value]));
	const merged = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
	for (const [key, raw] of stored) {
		if (!(key in DEFAULT_SETTINGS)) continue;
		try {
			merged[key] = JSON.parse(raw);
		} catch {
			merged[key] = raw;
		}
	}
	return merged as AppSettings;
}

export function updateSettings(patch: Partial<AppSettings>) {
	const entries = Object.entries(patch).filter(([key]) => key in DEFAULT_SETTINGS);
	if (entries.length === 0) return;
	db.transaction((tx) => {
		for (const [key, value] of entries) {
			tx.insert(settings)
				.values({ key, value: JSON.stringify(value) })
				.onConflictDoUpdate({ target: settings.key, set: { value: JSON.stringify(value) } })
				.run();
		}
	});
}

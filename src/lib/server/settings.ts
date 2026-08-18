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
	// Empty means "let yt-dlp pick its own clients", which is what you want almost always. An
	// override here restricts which YouTube clients yt-dlp may use, and restricting it costs
	// resolution: the `android` client, for instance, only ever offers the muxed 360p format. Set
	// this only to work around a YouTube breakage, and clear it again afterwards.
	playerClients: ''
};

/**
 * Until this change the default was `android,web_safari`, chosen to dodge an HTTP 403 that the
 * nightly yt-dlp no longer suffers from. It silently capped every download at 360p, so instances
 * carrying that persisted value are migrated back to the default. Safe to delete once no
 * deployment predates it.
 */
const SUPERSEDED_PLAYER_CLIENTS = new Set(['android,web_safari', 'android']);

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

	if (
		typeof merged.playerClients === 'string' &&
		SUPERSEDED_PLAYER_CLIENTS.has(merged.playerClients.trim())
	) {
		merged.playerClients = '';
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

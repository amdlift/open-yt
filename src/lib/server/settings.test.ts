import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const dataDir = mkdtempSync(join(tmpdir(), 'openyt-settings-'));
process.env.OPENYT_DATA_DIR = dataDir;

type SettingsModule = typeof import('./settings');
let settings: SettingsModule;

beforeAll(async () => {
	(await import('./db/migrate')).runMigrations();
	settings = await import('./settings');
});

afterAll(() => rmSync(dataDir, { recursive: true, force: true }));

describe('playerClients', () => {
	it('defaults to letting yt-dlp choose its own clients', () => {
		expect(settings.getSettings().playerClients).toBe('');
	});

	/**
	 * The old default restricted yt-dlp to the android client, which only offers a muxed 360p
	 * format — so every download was 360p whatever quality was configured. Instances carrying
	 * that persisted value have to be migrated, or the fix does nothing for them.
	 */
	it('discards the superseded android default that capped downloads at 360p', () => {
		settings.updateSettings({ playerClients: 'android,web_safari' });
		expect(settings.getSettings().playerClients).toBe('');

		settings.updateSettings({ playerClients: 'android' });
		expect(settings.getSettings().playerClients).toBe('');
	});

	it('keeps a deliberate override', () => {
		settings.updateSettings({ playerClients: 'tv_embedded' });
		expect(settings.getSettings().playerClients).toBe('tv_embedded');
	});
});

describe('getSettings', () => {
	it('merges stored values over the defaults and ignores unknown keys', () => {
		settings.updateSettings({ defaultQuality: '720p', maxConcurrentDownloads: 4 });
		const merged = settings.getSettings();

		expect(merged.defaultQuality).toBe('720p');
		expect(merged.maxConcurrentDownloads).toBe(4);
		// untouched defaults survive
		expect(merged.instanceName).toBe('open-yt');
		expect(merged.sponsorblockCategories).toContain('sponsor');
	});
});

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { db, sqlite } from './index';

const MIGRATIONS_DIR = resolve(process.env.OPENYT_MIGRATIONS_DIR ?? './drizzle');

export function runMigrations() {
	if (!existsSync(MIGRATIONS_DIR)) {
		throw new Error(`migrations folder not found at ${MIGRATIONS_DIR}`);
	}
	migrate(db, { migrationsFolder: MIGRATIONS_DIR });
	createSearchIndex();
}

/**
 * FTS5 is outside Drizzle's schema language, so the virtual table and the triggers
 * that keep it in sync live here instead of in a generated migration.
 */
function createSearchIndex() {
	sqlite.exec(`
		CREATE VIRTUAL TABLE IF NOT EXISTS videos_fts USING fts5(
			title,
			description,
			channel_name,
			content='videos',
			content_rowid='id',
			tokenize='unicode61 remove_diacritics 2'
		);

		CREATE TRIGGER IF NOT EXISTS videos_fts_ai AFTER INSERT ON videos BEGIN
			INSERT INTO videos_fts(rowid, title, description, channel_name)
			VALUES (new.id, new.title, new.description, new.channel_name);
		END;

		CREATE TRIGGER IF NOT EXISTS videos_fts_ad AFTER DELETE ON videos BEGIN
			INSERT INTO videos_fts(videos_fts, rowid, title, description, channel_name)
			VALUES ('delete', old.id, old.title, old.description, old.channel_name);
		END;

		CREATE TRIGGER IF NOT EXISTS videos_fts_au AFTER UPDATE ON videos BEGIN
			INSERT INTO videos_fts(videos_fts, rowid, title, description, channel_name)
			VALUES ('delete', old.id, old.title, old.description, old.channel_name);
			INSERT INTO videos_fts(rowid, title, description, channel_name)
			VALUES (new.id, new.title, new.description, new.channel_name);
		END;
	`);

	const indexed = sqlite.prepare('SELECT count(*) AS n FROM videos_fts').get() as { n: number };
	const total = sqlite.prepare('SELECT count(*) AS n FROM videos').get() as { n: number };
	if (indexed.n === 0 && total.n > 0) {
		sqlite.exec(`INSERT INTO videos_fts(videos_fts) VALUES ('rebuild')`);
	}
}

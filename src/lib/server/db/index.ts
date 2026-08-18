import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { DB_PATH, ensureDirs } from '../paths';
import * as schema from './schema';

ensureDirs();

export const sqlite = new Database(DB_PATH);

sqlite.pragma('journal_mode = WAL');
sqlite.pragma('synchronous = NORMAL');
sqlite.pragma('foreign_keys = ON');
sqlite.pragma('busy_timeout = 10000');

export const db = drizzle(sqlite, { schema });
export { schema };

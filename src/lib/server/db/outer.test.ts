import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

process.env.OPENYT_DATA_DIR = mkdtempSync(join(tmpdir(), 'openyt-outer-'));

type Deps = {
	sql: typeof import('drizzle-orm').sql;
	db: typeof import('./index').db;
	schema: typeof import('./schema');
	outer: typeof import('./outer').outer;
};

let deps: Deps;

beforeAll(async () => {
	const drizzle = await import('drizzle-orm');
	deps = {
		sql: drizzle.sql,
		db: (await import('./index')).db,
		schema: await import('./schema'),
		outer: (await import('./outer')).outer
	};
});

describe('outer', () => {
	it('renders a table-qualified reference', () => {
		const { db, outer, schema, sql } = deps;
		const rendered = db
			.select({ a: sql`${outer(schema.sources.id)}`, b: sql`${outer(schema.videos.fileSize)}` })
			.from(schema.sources)
			.toSQL().sql;

		expect(rendered).toContain('"sources"."id"');
		expect(rendered).toContain('"videos"."file_size"');
	});

	/**
	 * Guards the bug this helper exists for: a bare interpolated column in a single-table
	 * select resolves against the subquery's own tables.
	 */
	it('keeps a correlated subquery bound to the outer row', () => {
		const { db, outer, schema, sql } = deps;
		const { sourceVideos, sources, videos } = schema;

		const unqualified = db
			.select({
				n: sql<number>`(
					select count(*) from ${sourceVideos}
					inner join ${videos} on ${videos.id} = ${sourceVideos.videoId}
					where ${sourceVideos.sourceId} = ${sources.id}
				)`
			})
			.from(sources)
			.toSQL().sql;

		const qualified = db
			.select({
				n: sql<number>`(
					select count(*) from ${sourceVideos}
					inner join ${videos} on ${videos.id} = ${sourceVideos.videoId}
					where ${sourceVideos.sourceId} = ${outer(sources.id)}
				)`
			})
			.from(sources)
			.toSQL().sql;

		expect(unqualified).not.toContain('"sources"."id"');
		expect(qualified).toContain('"source_id" = "sources"."id"');
	});
});

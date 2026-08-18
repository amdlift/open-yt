import { getTableName, sql, type AnyColumn } from 'drizzle-orm';

/**
 * Renders a fully-qualified `"table"."column"` reference for use inside `sql` templates.
 *
 * Drizzle only qualifies interpolated columns when the surrounding query has a JOIN. In a
 * single-table select it emits a bare `"id"`, so a correlated subquery whose inner tables
 * expose the same column name silently binds to the inner table instead of the outer row —
 * `where "source_id" = "id"` matching videos.id rather than sources.id. Always wrap the
 * outer column of a correlated subquery in this helper.
 */
export function outer(column: AnyColumn) {
	return sql.raw(`"${getTableName(column.table)}"."${column.name}"`);
}

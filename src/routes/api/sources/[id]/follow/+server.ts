import { error, json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { requireApiUser } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { sources, userFollows } from '$lib/server/db/schema';
import type { RequestHandler } from './$types';

function sourceId(rawId: string) {
	const id = Number(rawId);
	if (!Number.isInteger(id)) throw error(400, 'Bad source id');
	const exists = db.select({ id: sources.id }).from(sources).where(eq(sources.id, id)).get();
	if (!exists) throw error(404, 'Unknown source');
	return id;
}

export const POST: RequestHandler = ({ locals, params }) => {
	const user = requireApiUser(locals);
	const id = sourceId(params.id);

	db.insert(userFollows).values({ userId: user.id, sourceId: id }).onConflictDoNothing().run();

	return json({ following: true });
};

export const DELETE: RequestHandler = ({ locals, params }) => {
	const user = requireApiUser(locals);
	const id = sourceId(params.id);

	db.delete(userFollows)
		.where(and(eq(userFollows.userId, user.id), eq(userFollows.sourceId, id)))
		.run();

	return json({ following: false });
};

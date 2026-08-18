import { fail } from '@sveltejs/kit';
import { eq, sql } from 'drizzle-orm';
import { hashPassword, pickAvatarColor, requireAdmin, validateCredentials } from '$lib/server/auth';
import { db } from '$lib/server/db';
import { likes, users, userPlaylists, watchHistory } from '$lib/server/db/schema';
import { outer } from '$lib/server/db/outer';
import { followAllSources } from '$lib/server/sources';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const rows = db
		.select({
			id: users.id,
			username: users.username,
			role: users.role,
			avatarColor: users.avatarColor,
			createdAt: users.createdAt,
			watched: sql<number>`(select count(*) from ${watchHistory} where ${watchHistory.userId} = ${outer(users.id)})`,
			liked: sql<number>`(select count(*) from ${likes} where ${likes.userId} = ${outer(users.id)} and ${likes.value} = 1)`,
			playlists: sql<number>`(select count(*) from ${userPlaylists} where ${userPlaylists.userId} = ${outer(users.id)})`
		})
		.from(users)
		.orderBy(users.username)
		.all();

	return { title: 'Users — admin', users: rows };
};

function adminCount() {
	return (
		db
			.select({ n: sql<number>`count(*)` })
			.from(users)
			.where(eq(users.role, 'admin'))
			.get()?.n ?? 0
	);
}

export const actions: Actions = {
	create: async ({ locals, request }) => {
		requireAdmin(locals);

		const form = await request.formData();
		const username = form.get('username');
		const password = form.get('password');
		const role = form.get('role') === 'admin' ? 'admin' : 'user';

		const problem = validateCredentials(username, password);
		if (problem) return fail(400, { error: problem });

		const name = String(username).trim();
		if (db.select({ id: users.id }).from(users).where(eq(users.username, name)).get()) {
			return fail(409, { error: 'That username is taken.' });
		}

		const created = db
			.insert(users)
			.values({
				username: name,
				passwordHash: await hashPassword(String(password)),
				role,
				avatarColor: pickAvatarColor(name)
			})
			.returning({ id: users.id })
			.get();

		followAllSources(created.id);
		return { created: name };
	},

	setRole: async ({ locals, request }) => {
		const admin = requireAdmin(locals);

		const form = await request.formData();
		const id = Number(form.get('id'));
		const role = form.get('role') === 'admin' ? 'admin' : 'user';

		if (!Number.isInteger(id)) return fail(400, { error: 'Bad user id.' });
		if (id === admin.id && role === 'user') {
			return fail(400, { error: 'You cannot remove your own admin rights.' });
		}
		if (role === 'user' && adminCount() <= 1) {
			return fail(400, { error: 'At least one administrator must remain.' });
		}

		db.update(users).set({ role }).where(eq(users.id, id)).run();
		return { ok: true };
	},

	resetPassword: async ({ locals, request }) => {
		requireAdmin(locals);

		const form = await request.formData();
		const id = Number(form.get('id'));
		const password = form.get('password');

		if (!Number.isInteger(id)) return fail(400, { error: 'Bad user id.' });
		if (typeof password !== 'string' || password.length < 8) {
			return fail(400, { error: 'New password must be at least 8 characters.' });
		}

		db.update(users)
			.set({ passwordHash: await hashPassword(password) })
			.where(eq(users.id, id))
			.run();

		return { ok: true };
	},

	delete: async ({ locals, request }) => {
		const admin = requireAdmin(locals);

		const form = await request.formData();
		const id = Number(form.get('id'));

		if (!Number.isInteger(id)) return fail(400, { error: 'Bad user id.' });
		if (id === admin.id) return fail(400, { error: 'You cannot delete your own account.' });

		const target = db.select({ role: users.role }).from(users).where(eq(users.id, id)).get();
		if (target?.role === 'admin' && adminCount() <= 1) {
			return fail(400, { error: 'At least one administrator must remain.' });
		}

		db.delete(users).where(eq(users.id, id)).run();
		return { ok: true };
	}
};

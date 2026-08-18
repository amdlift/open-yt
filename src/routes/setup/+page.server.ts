import { fail, redirect } from '@sveltejs/kit';
import {
	createSession,
	hasAnyUser,
	hashPassword,
	pickAvatarColor,
	validateCredentials
} from '$lib/server/auth';
import { db } from '$lib/server/db';
import { users } from '$lib/server/db/schema';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	if (hasAnyUser()) throw redirect(303, '/login');
	return { title: 'Set up open-yt' };
};

export const actions: Actions = {
	default: async ({ cookies, request }) => {
		if (hasAnyUser()) throw redirect(303, '/login');

		const form = await request.formData();
		const username = form.get('username');
		const password = form.get('password');
		const confirm = form.get('confirm');

		const problem = validateCredentials(username, password);
		if (problem) return fail(400, { error: problem, username: String(username ?? '') });
		if (password !== confirm) {
			return fail(400, { error: 'Those passwords do not match.', username: String(username) });
		}

		const name = String(username).trim();
		const created = db
			.insert(users)
			.values({
				username: name,
				passwordHash: await hashPassword(String(password)),
				role: 'admin',
				avatarColor: pickAvatarColor(name)
			})
			.returning({ id: users.id })
			.get();

		createSession(created.id, cookies, request);
		throw redirect(303, '/admin/sources');
	}
};

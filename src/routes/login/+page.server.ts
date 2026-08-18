import { fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import {
	createSession,
	hasAnyUser,
	hashPassword,
	pickAvatarColor,
	validateCredentials,
	verifyPassword
} from '$lib/server/auth';
import { db } from '$lib/server/db';
import { users } from '$lib/server/db/schema';
import { getSettings } from '$lib/server/settings';
import { followAllSources } from '$lib/server/sources';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	if (!hasAnyUser()) throw redirect(303, '/setup');
	if (locals.user) throw redirect(303, url.searchParams.get('redirectTo') ?? '/');

	const settings = getSettings();
	return {
		title: `Sign in — ${settings.instanceName}`,
		instanceName: settings.instanceName,
		registrationOpen: settings.registrationOpen
	};
};

function safeRedirect(target: string | null) {
	if (!target || !target.startsWith('/') || target.startsWith('//')) return '/';
	return target;
}

export const actions: Actions = {
	login: async ({ cookies, request, url }) => {
		const form = await request.formData();
		const username = String(form.get('username') ?? '').trim();
		const password = String(form.get('password') ?? '');

		const user = db.select().from(users).where(eq(users.username, username)).get();
		const ok = user ? await verifyPassword(password, user.passwordHash) : false;

		if (!user || !ok) {
			return fail(400, { error: 'Wrong username or password.', username });
		}

		createSession(user.id, cookies, request);
		throw redirect(303, safeRedirect(url.searchParams.get('redirectTo')));
	},

	register: async ({ cookies, request }) => {
		if (!getSettings().registrationOpen) {
			return fail(403, { error: 'Sign-ups are closed on this instance.', register: true });
		}

		const form = await request.formData();
		const username = form.get('username');
		const password = form.get('password');

		const problem = validateCredentials(username, password);
		if (problem) {
			return fail(400, { error: problem, username: String(username ?? ''), register: true });
		}

		const name = String(username).trim();
		if (db.select({ id: users.id }).from(users).where(eq(users.username, name)).get()) {
			return fail(409, { error: 'That username is taken.', username: name, register: true });
		}

		const created = db
			.insert(users)
			.values({
				username: name,
				passwordHash: await hashPassword(String(password)),
				role: 'user',
				avatarColor: pickAvatarColor(name)
			})
			.returning({ id: users.id })
			.get();

		followAllSources(created.id);
		createSession(created.id, cookies, request);
		throw redirect(303, '/');
	}
};

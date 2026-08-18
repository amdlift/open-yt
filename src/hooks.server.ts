import type { Handle } from '@sveltejs/kit';
import { redirect } from '@sveltejs/kit';
import { boot } from '$lib/server/boot';
import { hasAnyUser, resolveSession, SESSION_COOKIE } from '$lib/server/auth';

boot();

const PUBLIC_ROUTES = ['/login', '/setup', '/api/health'];

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = resolveSession(event.cookies.get(SESSION_COOKIE));
	event.locals.theme = event.cookies.get('openyt_theme') === 'light' ? 'light' : 'dark';

	const { pathname } = event.url;
	const isPublic = PUBLIC_ROUTES.some(
		(route) => pathname === route || pathname.startsWith(`${route}/`)
	);

	if (!isPublic && !event.locals.user) {
		if (!hasAnyUser()) throw redirect(303, '/setup');
		if (pathname.startsWith('/api/')) return new Response('Sign in required', { status: 401 });
		const target =
			pathname === '/'
				? '/login'
				: `/login?redirectTo=${encodeURIComponent(pathname + event.url.search)}`;
		throw redirect(303, target);
	}

	if (pathname === '/setup' && hasAnyUser()) throw redirect(303, '/login');

	return resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%openyt.theme%', event.locals.theme)
	});
};

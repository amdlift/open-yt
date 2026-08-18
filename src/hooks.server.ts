import type { Handle } from '@sveltejs/kit';
import { redirect, text } from '@sveltejs/kit';
import { boot } from '$lib/server/boot';
import { hasAnyUser, resolveSession, SESSION_COOKIE } from '$lib/server/auth';
import { isCrossSiteRequest, requestHost, UNSAFE_METHODS } from '$lib/server/csrf';

boot();

// /offline is public so the service worker can precache it, and so it still renders when the
// session cookie is gone. The root layout draws it bare when locals.user is null.
const PUBLIC_ROUTES = ['/login', '/setup', '/offline', '/api/health'];

const THEME_COLORS = { dark: '#0f0f0f', light: '#ffffff' } as const;

export const handle: Handle = async ({ event, resolve }) => {
	// Replaces SvelteKit's built-in origin check, which is disabled in svelte.config.js
	// because it depends on an origin adapter-node can only guess. See lib/server/csrf.ts.
	if (UNSAFE_METHODS.has(event.request.method)) {
		const origin = event.request.headers.get('origin');
		if (isCrossSiteRequest(origin, requestHost(event.request.headers))) {
			return text(`Cross-site ${event.request.method} requests are forbidden`, { status: 403 });
		}
	}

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
		transformPageChunk: ({ html }) =>
			html
				.replace('%openyt.theme%', event.locals.theme)
				// Matching theme-color keeps the Android status bar in step with the chosen theme.
				.replace('%openyt.themecolor%', THEME_COLORS[event.locals.theme])
	});
};

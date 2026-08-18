export const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * SvelteKit's own CSRF guard compares the Origin header against `event.url.origin`, but
 * adapter-node has to guess that origin when ORIGIN is unset — it assumes https, so a plain
 * http instance rejects every form post. Comparing Origin's host to the request's own Host
 * header is something the server can always answer truthfully, over http or https, direct or
 * behind a proxy, with nothing to configure.
 *
 * A missing Origin means a non-browser client (curl, scripts): browsers always attach Origin
 * to cross-site unsafe requests, so letting these through does not open up CSRF.
 */
export function isCrossSiteRequest(origin: string | null, host: string | null): boolean {
	if (!origin) return false;
	if (origin === 'null') return true;

	try {
		return new URL(origin).host !== host;
	} catch {
		return true;
	}
}

/** Behind a reverse proxy the original host arrives in x-forwarded-host. */
export function requestHost(headers: Headers): string | null {
	const forwarded = headers.get('x-forwarded-host');
	if (forwarded) return forwarded.split(',')[0].trim();
	return headers.get('host');
}

export function isForwardedHttps(headers: Headers): boolean {
	const proto = headers.get('x-forwarded-proto');
	if (!proto) return false;
	return proto.split(',')[0].trim().toLowerCase() === 'https';
}

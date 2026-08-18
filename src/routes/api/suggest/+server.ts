import { json } from '@sveltejs/kit';
import { requireApiUser } from '$lib/server/auth';
import { suggestTerms } from '$lib/server/queries';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, url }) => {
	requireApiUser(locals);

	const query = url.searchParams.get('q')?.trim() ?? '';
	if (query.length < 2) return json([]);

	return json(suggestTerms(query));
};

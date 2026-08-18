import { requireUser } from '$lib/server/auth';
import { searchLibrary } from '$lib/server/queries';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const user = requireUser(locals);
	const query = url.searchParams.get('search_query')?.trim() ?? '';
	const tab = url.searchParams.get('tab') === 'youtube' ? 'youtube' : 'library';

	return {
		title: query ? `${query} — open-yt` : 'Search',
		query,
		tab,
		results: query ? searchLibrary(user.id, query) : { videos: [], channels: [], playlists: [] },
		isAdmin: user.role === 'admin'
	};
};

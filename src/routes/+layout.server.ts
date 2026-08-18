import { subscriptionsForUser } from '$lib/server/queries';
import { getSettings, QUALITIES } from '$lib/server/settings';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => {
	const settings = getSettings();

	return {
		user: locals.user,
		theme: locals.theme,
		instanceName: settings.instanceName,
		qualities: QUALITIES,
		sourceDefaults: {
			quality: settings.defaultQuality,
			retentionDays: settings.defaultRetentionDays,
			backfillDays: settings.defaultBackfillDays
		},
		subscriptions: locals.user ? subscriptionsForUser(locals.user.id) : []
	};
};

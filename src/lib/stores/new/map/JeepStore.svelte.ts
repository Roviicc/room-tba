import type { CampusSpot } from '#lib/functions/campus.remote.js';

/** What the jeep list shows, kept while a route from it is open. */
export default class JeepStore {
	tab: 'near' | 'campus' | 'away' = $state('near');
	/** A building to start from, for a student who keeps location off. */
	building: (CampusSpot & { lat: number; lon: number }) | null = $state.raw(null);
	/** Where to get on each route, closest first; singled out on the map. */
	near: { routeId: string; stopIndex: number }[] = $state.raw([]);
}

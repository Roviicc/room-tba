/** The places every screen size keeps one tap away. */
export const PRIMARY_TABS = [
	{ id: 'map', label: 'Map', path: '/map' },
	{ id: 'today', label: 'Today', path: '/map/today' },
	{ id: 'planner', label: 'Planner', path: '/map/planner' }
] as const;

export type PrimaryTab = (typeof PRIMARY_TABS)[number]['id'];

/** The tab a route belongs to; everything else on the map is the map's. */
export function primaryTab(routeId: string | null): PrimaryTab {
	if (routeId?.startsWith('/(app)/map/today')) return 'today';
	if (routeId?.startsWith('/(app)/map/planner')) return 'planner';
	return 'map';
}

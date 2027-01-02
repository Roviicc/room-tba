import { page } from '$app/state';
import { campusTransit } from '#lib/campus.config.js';

export type MapFilterId =
	| 'explore'
	| 'buildings'
	| 'dorms'
	| 'food'
	| 'jeepney'
	| 'events'
	| 'landmarks'
	| 'offices'
	| 'services'
	| 'organizations'
	| 'colleges'
	| 'divisions'
	| 'classes';

export type MapFilter = { id: MapFilterId; label: string; icon: string; path: string };

/** By how often a student needs them; a phone shows the first three or four. */
export const MAP_FILTERS: MapFilter[] = [
	{ id: 'explore', label: 'Explore', icon: 'explore', path: '/map/explore' },
	{ id: 'buildings', label: 'Class buildings', icon: 'building', path: '/map/buildings' },
	{ id: 'dorms', label: 'Dorms', icon: 'dorm', path: '/map/dorms' },
	{ id: 'food', label: 'Food & stores', icon: 'store', path: '/map/places?kind=food' },
	...(campusTransit.enabled
		? [
				{
					id: 'jeepney' as const,
					// "Jeep & bus routes" names the list; the filter is shorter.
					label: campusTransit.label.replace(/ routes$/i, ''),
					icon: 'jeepney',
					path: '/map/transit'
				}
			]
		: [])
];

/** Useful, but rarely the first thing anyone looks for. */
export const MORE_FILTERS: MapFilter[] = [
	{ id: 'events', label: 'Events', icon: 'event', path: '/map/events' },
	{ id: 'landmarks', label: 'Landmarks', icon: 'landmark', path: '/map/places?kind=landmarks' },
	{ id: 'offices', label: 'Offices', icon: 'office', path: '/map/units' },
	{ id: 'services', label: 'Services', icon: 'info', path: '/map/places?kind=services' },
	{
		id: 'organizations',
		label: 'Student orgs',
		icon: 'organization',
		path: '/map/organizations'
	},
	{ id: 'colleges', label: 'Colleges', icon: 'class', path: '/map/colleges' },
	{ id: 'divisions', label: 'Divisions', icon: 'class', path: '/map/divisions' },
	{ id: 'classes', label: 'Classes', icon: 'list', path: '/map/classes' }
];

/** The category that is on, read from the address, or null. */
export function activeMapFilter(): MapFilter | null {
	const path = page.route.id?.replace('/(app)', '');
	const kind = page.url.searchParams.get('kind');
	return (
		[...MAP_FILTERS, ...MORE_FILTERS].find((filter) => {
			const [filterPath, query] = filter.path.split('?kind=');
			return filterPath === path && (query ?? null) === kind;
		}) ?? null
	);
}

const SCREENS = ['today', 'planner', 'final-exams', 'calendar'];
const FORMS = ['add', 'add-event', 'admin'];

/** What the page beside the map is, which decides what else is on screen. */
export type MapView = 'home' | 'list' | 'place' | 'trip' | 'form' | 'screen' | 'model';

export function mapView(routeId: string | null): MapView {
	const [section, detail, more] = (routeId ?? '').replace('/(app)/map', '').split('/').slice(1);
	if (!section) return 'home';
	if (SCREENS.includes(section)) return 'screen';
	if (FORMS.includes(section)) return 'form';
	if (section === 'directions') return 'trip';
	if (section === 'pin') return 'place';
	// A building in 3D stands in for the map.
	if (more === '3d') return 'model';
	return detail ? 'place' : 'list';
}

/** Lists whose places have pins of one kind. */
export const PINNED: Partial<Record<MapFilterId, PinKind>> = {
	buildings: 'building',
	dorms: 'dorm',
	food: 'food',
	landmarks: 'landmark',
	services: 'service',
	offices: 'office',
	organizations: 'organization'
};
export type PinKind =
	| 'building'
	| 'dorm'
	| 'food'
	| 'landmark'
	| 'service'
	| 'office'
	| 'organization';

/** A list of pinned places shows only its own pins on the map. */
export function pinFilter(): PinKind | null {
	const filter = activeMapFilter();
	return (filter && PINNED[filter.id]) ?? null;
}

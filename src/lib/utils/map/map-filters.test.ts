import { describe, expect, test } from 'vitest';
import { mapView } from './map-filters.js';
import { primaryTab } from './primary-tabs.js';

describe('what a map page is', () => {
	test.each([
		['/(app)/map', 'home'],
		['/(app)/map/dorms', 'list'],
		['/(app)/map/dorms/[id]', 'place'],
		['/(app)/map/transit/[route]/[stop]', 'place'],
		['/(app)/map/directions', 'trip'],
		['/(app)/map/add', 'form'],
		['/(app)/map/planner/friends/[code]', 'screen']
	])('%s is %s', (route, view) => {
		expect(mapView(route)).toBe(view);
	});

	test('everything but Today and the Planner belongs to the Map tab', () => {
		expect(primaryTab('/(app)/map/buildings/[id]')).toBe('map');
		expect(primaryTab('/(app)/map/today')).toBe('today');
		expect(primaryTab('/(app)/map/planner/friends')).toBe('planner');
	});
});

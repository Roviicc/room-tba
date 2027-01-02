import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, test, vi } from 'vitest';
import { JEEPNEY_ROUTES, type JeepneyRoute } from '#lib/constants/map/jeepney-routes.js';
import { transitStopKey } from '#lib/utils/transit/transit-reports.js';
import TransitRoute from './TransitRoute.svelte';

// Thursday 8 October 2026, 10:00 AM in Los Baños.
const NOW = Date.UTC(2026, 9, 8, 2, 0);
const { reports, jeeps } = vi.hoisted(() => ({
	reports: { value: [] as unknown[] },
	jeeps: { near: [] as unknown[] }
}));

vi.mock('#lib/functions/transit.remote.js', () => ({
	getRouteReports: () =>
		Object.assign(Promise.resolve({ now: NOW, reports: reports.value }), {
			refresh: () => {}
		})
}));
vi.mock('#lib/utils/context.js', () => ({
	getJeepStore: () => jeeps,
	getToast: () => ({ show: () => {} })
}));

const withGeometry = (route: JeepneyRoute) => ({
	...route,
	geometry: { line: null, source: 'stops-only' as const, caveat: null }
});
const routeOf = (id: string) => {
	const route = JEEPNEY_ROUTES.find((entry) => entry.id === id);
	if (!route) throw new Error(`no route ${id}`);
	return withGeometry(route);
};

describe('TransitRoute', () => {
	test('a campus jeep: direction, where to board, fare and stop count', async () => {
		const ontab = vi.fn();
		render(TransitRoute, { route: routeOf('kaliwa-kanan'), ontab });

		expect(screen.getByRole('heading', { name: 'Kaliwa / Kanan' })).toBeVisible();
		expect(screen.getByText('₱14 regular, ₱12 student, PWD or senior')).toBeVisible();
		expect(screen.getByRole('link', { name: '19 stops' })).toHaveAttribute(
			'href',
			'/map/transit/kaliwa-kanan?view=stops'
		);
		await fireEvent.click(screen.getByRole('tab', { name: 'Kaliwa' }));
		expect(ontab).toHaveBeenCalledWith('reverse');
	});

	test('with a location, it points at the nearest stop and says the walk', () => {
		const route = routeOf('kaliwa-kanan');
		const index = route.stops.findIndex((stop) => stop.name === 'Main Library');
		const library = route.stops[index];
		render(TransitRoute, {
			route,
			coords: [library.lon, library.lat],
			walks: { [transitStopKey(library)]: 240 }
		});

		expect(screen.getByText('Main Library')).toBeVisible();
		expect(screen.getByText('Your nearest stop, 4 min walk')).toBeVisible();
		expect(jeeps.near).toEqual([{ routeId: 'kaliwa-kanan', stopIndex: index }]);
	});

	test('Forestry boards at the terminal, whichever way it goes', () => {
		render(TransitRoute, {
			route: routeOf('forestry'),
			reversed: true,
			coords: [121.2434, 14.1676]
		});

		expect(screen.getByText('Board at the terminal')).toBeVisible();
		expect(screen.getByText(/^Upper Forestry/)).toBeVisible();
		expect(screen.getByRole('link', { name: 'Go to terminal' })).toBeVisible();
	});

	test('the stop list follows the direction, and keeps the listed stop numbers', () => {
		const route = routeOf('kaliwa-kanan');
		render(TransitRoute, { route, allStops: true, reversed: true });

		expect(screen.getByRole('heading', { name: 'Kaliwa, 19 stops' })).toBeVisible();
		const second = screen.getAllByRole('listitem')[1];
		expect(second).toHaveTextContent(route.stops.at(-2)?.name ?? '');
		expect(second.querySelector('a')).toHaveAttribute(
			'href',
			`/map/transit/kaliwa-kanan/${route.stops.length - 1}?dir=reverse`
		);
	});

	test('a bus: the seat price, where to book and when it leaves', () => {
		render(TransitRoute, {
			route: withGeometry({
				id: 'uplb-to-upd',
				name: 'UPLB → UP Diliman',
				description: '',
				color: '#0f766e',
				fare: { regular: 0, discounted: 0 },
				stops: []
			})
		});

		expect(screen.getByText(/^₱197 on DLTB’s site/)).toBeVisible();
		expect(screen.getByRole('link', { name: 'Book on DLTB' })).toHaveAttribute(
			'href',
			'https://dltb.ph/'
		);
		expect(screen.getByText('1:00 PM')).toBeVisible();
	});

	test('shows the newest jeep report and the frequency', async () => {
		const route = routeOf('kaliwa-kanan');
		const stop = route.stops[1];
		reports.value = [30, 22, 14, 6].map((minutes) => ({
			routeId: route.id,
			stopKey: transitStopKey(stop),
			direction: 'forward',
			full: false,
			at: new Date(NOW - minutes * 60_000).toISOString()
		}));
		render(TransitRoute, { route });

		expect(await screen.findByText(`Last jeep reported 6 min ago at ${stop.name}`)).toBeVisible();
		expect(screen.getByText(`About every 8 min lately at ${stop.name}`)).toBeVisible();
	});
});

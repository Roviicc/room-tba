import {
	CAMPUS_ROUTE_DISPLAY,
	OUT_OF_TOWN_ROUTES,
	type RouteLine
} from '#lib/constants/map/transit-display.js';
import type { JeepneyRoute, JeepneyStop } from '#lib/constants/map/jeepney-routes.js';
import { distanceMeters } from '#lib/utils/campus/campus-route.js';
import { darkenForWhiteText } from '#lib/utils/color-contrast.js';
import { isLoopRoute } from '#lib/utils/transit/transit-route-kind.js';

type RouteLike = { id: string; name: string; color: string };

/** The title, color and line a route keeps on every screen and on the map. */
export function routeDisplay(route: RouteLike): {
	title: string;
	color: string;
	line: RouteLine;
} {
	const campus = CAMPUS_ROUTE_DISPLAY[route.id];
	if (campus) return campus;
	return {
		title: outOfTown(route.id)?.title ?? route.name,
		color: darkenForWhiteText(route.color),
		line: 'solid'
	};
}

/** The out-of-town entry a route belongs to, as its way there or back. */
export function outOfTown(id: string) {
	return OUT_OF_TOWN_ROUTES.find((entry) => entry.id === id || entry.backId === id) ?? null;
}

/** A loop's closing stop is its first one again. */
export function boardableStops(route: JeepneyRoute) {
	return isLoopRoute(route) ? route.stops.slice(0, -1) : route.stops;
}

/** Where to board a route that only has room at its terminals, else -1. */
export function terminalIndex(route: JeepneyRoute, reversed: boolean): number {
	const terminals = CAMPUS_ROUTE_DISPLAY[route.id]?.terminals;
	if (!terminals) return -1;
	const name = terminals[reversed ? 'reverse' : 'forward'];
	// Renamed since: a trip still starts at its first stop.
	return Math.max(
		0,
		route.stops.findIndex((stop) => stop.name === name)
	);
}

/** Index of the stop closest to a [lon, lat], or -1 for a route with none. */
export function nearestStopIndex(
	route: JeepneyRoute,
	[lon, lat]: readonly [number, number]
): number {
	let best = -1;
	let bestMeters = Number.POSITIVE_INFINITY;
	boardableStops(route).forEach((stop, index) => {
		const meters = distanceMeters(stop, { lat, lon });
		if (meters < bestMeters) {
			best = index;
			bestMeters = meters;
		}
	});
	return best;
}

/** Where rides out of town start, each place once. */
export function awayStops(routes: readonly JeepneyRoute[]): JeepneyStop[] {
	return OUT_OF_TOWN_ROUTES.flatMap(
		({ id }) => routes.find((route) => route.id === id)?.stops[0] ?? []
	).filter((stop, i, all) => all.findIndex((other) => distanceMeters(other, stop) < 120) === i);
}

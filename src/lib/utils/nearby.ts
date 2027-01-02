import type { CampusSpot } from '#lib/functions/campus.remote.js';
import { distanceMeters } from './campus/campus-route.js';
import type { PinKind } from './map/map-filters.js';

export const SPOT_ICONS: Record<PinKind, string> = {
	building: 'building',
	dorm: 'dorm',
	food: 'store',
	landmark: 'landmark',
	service: 'info',
	office: 'office',
	organization: 'organization'
};

/** "Class building", "Dorm", "Landmark": what a spot is, on a card. */
export function spotKind(spot: CampusSpot): string {
	if (spot.kind === 'building') return spot.category ?? 'Building';
	if (spot.kind === 'dorm') return 'Dorm';
	return spot.kind === 'landmark' ? 'Landmark' : (spot.detail ?? 'On campus');
}

/** What a student might walk over to see, closest first. */
export function nearestSpots(
	spots: readonly CampusSpot[],
	from: { lat: number; lon: number },
	limit: number
): (CampusSpot & { meters: number })[] {
	return spots
		.flatMap((spot) =>
			spot.lat == null || spot.lon == null || !['building', 'dorm', 'landmark'].includes(spot.kind)
				? []
				: [{ ...spot, meters: distanceMeters(from, { lat: spot.lat, lon: spot.lon }) }]
		)
		.sort((a, b) => a.meters - b.meters)
		.slice(0, limit);
}

/** The closest named spot within `meters`, to say where a point is. */
export function nameOfPoint(
	spots: readonly CampusSpot[],
	at: { lat: number; lon: number },
	meters: number
): string | undefined {
	const [spot] = nearestSpots(spots, at, 1);
	return spot && spot.meters < meters ? spot.name : undefined;
}

/** GPS rounded to about 10 m, so a moving fix reuses the same answer. */
export function roundedPoint(coords: [number, number]): { lat: number; lon: number } {
	const round = (n: number) => Math.round(n * 1e4) / 1e4;
	return { lat: round(coords[1]), lon: round(coords[0]) };
}

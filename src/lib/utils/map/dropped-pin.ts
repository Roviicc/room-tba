/** A spot someone pointed at on the map, kept in the address of its page. */
export type MapSpot = { lat: number; lon: number };

/** "14.16512, 121.24138": the order people paste into other maps. */
export function formatSpot({ lat, lon }: MapSpot): string {
	return `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
}

export function parseSpot(text: string | null): MapSpot | null {
	const [lat, lon, ...rest] = (text ?? '').split(',').map((part) => Number(part.trim() || NaN));
	if (rest.length > 0 || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return null;
	return { lat, lon };
}

export const droppedPinPath = (spot: MapSpot) => `/map/pin?at=${formatSpot(spot).replace(' ', '')}`;

/**
 * Directions to or from a spot. On a trip already, the spot takes that end of
 * it and the rest stays.
 */
export function directionsWith(
	end: 'to' | 'from',
	spot: MapSpot,
	name: string,
	trip?: { search: string }
): string {
	const params = new URLSearchParams(trip?.search);
	params.set(end, formatSpot(spot).replace(' ', ''));
	params.set(end === 'to' ? 'name' : 'fromName', name);
	return `/map/directions?${params}`;
}

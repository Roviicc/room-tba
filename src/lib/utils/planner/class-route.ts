import { getBuildingsOfRooms } from '#lib/functions/rooms.remote.js';
import type { PlannedSection } from './types.js';

/** The buildings a plan's classes meet in. */
export async function buildingsOfClasses(
	sections: Pick<PlannedSection, 'roomCode'>[]
): Promise<Set<number>> {
	const codes = [...new Set(sections.flatMap(({ roomCode }) => roomCode ?? []))];
	if (codes.length === 0) return new Set();
	const rooms = await getBuildingsOfRooms(codes);
	return new Set(rooms.flatMap(({ buildingId }) => buildingId ?? []));
}

/** Directions through a day's rooms in order, or null with nowhere to walk. */
export async function dayRouteHref(entries: { roomCode: string | null }[]): Promise<string | null> {
	const order = entries
		.flatMap(({ roomCode }) => roomCode ?? [])
		// Two classes in a row in one room are one stop.
		.filter((code, i, all) => code !== all[i - 1]);
	if (order.length < 2) return null;
	const ids = new Map((await getBuildingsOfRooms([...new Set(order)])).map((r) => [r.code, r.id]));
	const stops = order.flatMap((name) => {
		const id = ids.get(name);
		return id === undefined ? [] : [{ point: `room:${id}`, name }];
	});
	const first = stops[0];
	const last = stops.at(-1);
	if (stops.length < 2 || !first || !last) return null;
	const params = new URLSearchParams({
		from: first.point,
		fromName: first.name,
		to: last.point,
		name: last.name
	});
	for (const { point, name } of stops.slice(1, -1)) params.append('via', `${point}|${name}`);
	return `/map/directions?${params}`;
}

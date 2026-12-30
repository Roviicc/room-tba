import type { PinGlyphName } from '#lib/components/map/PinGlyph.svelte';
import type { PinTarget } from '#lib/stores/new/editor/MapEditStore.svelte.js';

export type Coordinates = [number, number];
export type CampusPin = {
	target: PinTarget;
	lngLat: Coordinates;
	icon: PinGlyphName;
	tone:
		| 'building'
		| 'dorm'
		| 'privateDorm'
		| 'organization'
		| 'office'
		| 'landmark'
		| 'establishment';
};

type Point = { x: number; y: number };
type Bounds = { west: number; east: number; south: number; north: number };
type View = {
	width: number;
	height: number;
	project: (coordinates: Coordinates) => Point;
};
export type PinGroup = Point & {
	pins: CampusPin[];
	offset: Coordinates;
	label: boolean;
};

export const pinId = ({ target }: CampusPin) => `${target.entityType}:${target.id}`;

// The largest button is 36px. Allow for its white rim, focus ring and marker rounding.
const separation = 42;
const distance = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

/** Sort once per data change. Panning then projects only the current campus slice. */
export function indexPins(pins: CampusPin[]) {
	const sorted = pins
		.slice()
		.sort((a, b) => a.lngLat[0] - b.lngLat[0] || pinId(a).localeCompare(pinId(b)));
	return ({ west, east, north, south }: Bounds) => {
		let low = 0;
		let high = sorted.length;
		while (low < high) {
			const mid = (low + high) >>> 1;
			if (sorted[mid].lngLat[0] < west) low = mid + 1;
			else high = mid;
		}
		const candidates: CampusPin[] = [];
		for (let i = low; i < sorted.length; i++) {
			const pin = sorted[i];
			const [lon, lat] = pin.lngLat;
			if (lon > east) break;
			if (lat >= south && lat <= north) candidates.push(pin);
		}
		return candidates;
	};
}

/**
 * One collision grid for all categories. Keep the first anchor fixed while merging
 * so a moved centroid can't obscure a third pin. Coordinates are CSS pixels after
 * projection, including pitch and bearing.
 */
export function groupPins(
	pins: CampusPin[],
	view: View,
	selected: CampusPin | undefined,
	labels: boolean
) {
	const groups: PinGroup[] = [];
	const buckets = new Map<string, PinGroup[]>();
	const active = selected && view.project(selected.lngLat);
	if (selected && active) {
		groups.push({ x: active.x, y: active.y, pins: [selected], offset: [0, 0], label: true });
	}
	for (const pin of pins) {
		if (pin === selected) continue;
		const point = view.project(pin.lngLat);
		let { x, y } = point;
		if (!(x >= 0 && y >= 0 && x <= view.width && y <= view.height)) continue;

		// A coincident neighbour must remain reachable without moving the selected
		// pin. Place it to one side, clear of both the pin and its label.
		if (
			active &&
			(distance(active, point) < separation ** 2 ||
				(Math.abs(x - active.x) < 112 && y < active.y - 8 && y > active.y - 78))
		) {
			const right =
				active.x < separation || (x >= active.x && active.x + separation + 18 < view.width);
			x = active.x + (right ? separation : -separation);
			y = active.y;
		}
		const col = Math.floor(x / separation);
		const row = Math.floor(y / separation);
		let nearest: PinGroup | undefined;
		let closest = separation ** 2;
		for (let i = col - 1; i <= col + 1; i++) {
			for (let j = row - 1; j <= row + 1; j++) {
				for (const group of buckets.get(`${i}:${j}`) ?? []) {
					const d = distance(group, { x, y });
					if (d < closest) {
						nearest = group;
						closest = d;
					}
				}
			}
		}
		if (nearest) {
			nearest.pins.push(pin);
			continue;
		}
		const group: PinGroup = { x, y, pins: [pin], offset: [x - point.x, y - point.y], label: false };
		groups.push(group);
		const key = `${col}:${row}`;
		const bucket = buckets.get(key);
		if (bucket) bucket.push(group);
		else buckets.set(key, [group]);
	}

	// Labels are optional. Never obscure a different button with one.
	if (labels && !active) {
		for (const group of groups) {
			if (group.pins.length !== 1 || group.pins[0].tone !== 'building') continue;
			group.label = !groups.some(
				(other) =>
					group !== other &&
					((Math.abs(group.x - other.x) < 112 && group.y - other.y > 6 && group.y - other.y < 78) ||
						(other.label && Math.abs(group.x - other.x) < 184 && Math.abs(group.y - other.y) < 32))
			);
		}
	}
	return groups;
}

export function pinBounds(pins: CampusPin[]): [Coordinates, Coordinates] {
	let west = Infinity,
		north = -Infinity,
		east = -Infinity,
		south = Infinity;
	for (const {
		lngLat: [lng, lat]
	} of pins) {
		west = Math.min(west, lng);
		east = Math.max(east, lng);
		south = Math.min(south, lat);
		north = Math.max(north, lat);
	}
	return [
		[west, south],
		[east, north]
	];
}

/** A wide-view orientation label belongs in clear space near the campus center. */
export function campusLabelOffset(
	groups: PinGroup[],
	center: Point,
	width: number,
	height: number,
	left = 0
) {
	const spots: Coordinates[] = [
		[0, -44],
		[0, 44],
		[68, 0],
		[-68, 0],
		[0, -90],
		[0, 90],
		[68, -44],
		[-68, -44],
		[68, 44],
		[-68, 44],
		[-108, 0],
		[108, 0]
	];
	return spots.find(([dx, dy]) => {
		const x = center.x + dx;
		const y = center.y + dy;
		if (x < left + 34 || x > width - 34 || y < 12 || y > height - 12) return false;
		if (y < 70 && x < 90) return false;
		if (y < 118 && x > width - 96) return false;
		return groups.every((group) => {
			const side = Math.abs(group.x - x);
			if (side < 58 && Math.abs(group.y - y) < 34) return false;
			return !group.label || side > 126 || Math.abs(group.y - 37 - y) > 27;
		});
	});
}

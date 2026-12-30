import { describe, expect, test } from 'vitest';
import {
	campusLabelOffset,
	groupPins,
	indexPins,
	pinBounds,
	pinId,
	type CampusPin,
	type PinGroup
} from './pin-clusters.js';

function building(id: number, x: number, y: number): CampusPin {
	return {
		target: { id, entityType: 'building', name: `Hall ${id}`, version: 1 },
		lngLat: [x, y],
		icon: 'school',
		tone: 'building'
	};
}

const flat = { width: 390, height: 844, project: ([x, y]: [number, number]) => ({ x, y }) };

function checkGroups(groups: PinGroup[], pins: CampusPin[]) {
	expect(groups.flatMap((group) => group.pins.map(pinId)).sort()).toEqual(pins.map(pinId).sort());
	for (const [i, group] of groups.entries()) {
		for (const other of groups.slice(i + 1)) {
			expect(Math.hypot(group.x - other.x, group.y - other.y)).toBeGreaterThanOrEqual(41.99);
		}
	}
}

describe('Campus pin collision layout', () => {
	test('keeps the campus label above the credits or hides it when the keyboard leaves no space', () => {
		const layout = (y: number, height: number) => {
			const hall = building(1, 195, y);
			const pins = [hall, building(2, 153, y), building(3, 237, y)];
			const groups = groupPins(pins, flat, hall, false);
			return campusLabelOffset(groups, { x: 195, y }, flat.width, height);
		};
		expect(layout(74, 116)).toEqual([-108, 0]);
		expect(layout(51, 76)).toBeUndefined();
	});

	test('moves the wide-view campus label away from both a selected label and adjacent cluster', () => {
		const pin = building(1, 190, 200);
		const pins = [pin, building(2, 190, 245), building(3, 190, 250)];
		const groups = groupPins(pins, flat, pin, false);
		const offset = campusLabelOffset(groups, { x: 190, y: 200 }, flat.width, flat.height);
		expect(offset).toEqual([68, 0]);
	});
	test('groups different categories at the same address, even with matching numeric IDs', () => {
		const hall = building(1, 100, 100);
		const cafe: CampusPin = {
			...hall,
			target: { ...hall.target, entityType: 'place', name: 'Café' },
			icon: 'establishment',
			tone: 'establishment'
		};
		const office: CampusPin = {
			...hall,
			target: { ...hall.target, entityType: 'organization', name: 'Office' },
			icon: 'office',
			tone: 'office'
		};
		const pins = [hall, cafe, office];
		const groups = groupPins(pins, flat, undefined, true);
		expect(groups).toHaveLength(1);
		expect(pinBounds(groups[0].pins)).toEqual([
			[100, 100],
			[100, 100]
		]);
		checkGroups(groups, pins);
		const active = groupPins(pins, flat, cafe, true);
		expect(active).toHaveLength(2);
		expect(active[0]).toMatchObject({ pins: [cafe], offset: [0, 0], label: true });
		expect(active[1].pins).toEqual([hall, office]);
		checkGroups(active, pins);
	});

	test('only projects candidates in the visible bounds and rejects points outside a rotated view', () => {
		const rows = [
			building(1, 400, 50),
			building(2, -20, 50),
			building(3, 50, 220),
			building(4, 50, 50),
			building(5, 100, 100)
		];
		const visible = indexPins(rows)({ west: 50, east: 400, south: 50, north: 100 });
		expect(visible.map(pinId)).toEqual(['building:4', 'building:5', 'building:1']);
		expect(groupPins(visible, flat, undefined, false)).toHaveLength(2);
		expect(pinBounds(rows)).toEqual([
			[-20, 50],
			[400, 220]
		]);
	});

	test('keeps the selected pin and label clear near a viewport edge', () => {
		const hall = building(1, 360, 115);
		const pins = [hall, building(2, 360, 115), building(3, 330, 68), building(4, 313, 105)];
		const groups = groupPins(pins, flat, hall, true);
		expect(groups[0].pins).toEqual([hall]);
		expect(groups[1].x).toBeLessThan(hall.lngLat[0]);
		checkGroups(groups, pins);
	});

	test('turns off persistent labels if they would cover a button', () => {
		const pins = [building(1, 130, 170), building(2, 180, 130)];
		expect(groupPins(pins, flat, undefined, true).map((g) => g.label)).toEqual([false, true]);
	});

	test('separates nearby buildings as zoom increases and recomputes after abrupt reversals', () => {
		const pins = [building(1, -20, 0), building(2, 0, 0), building(3, 20, 0)];
		for (const zoom of [13, 14, 15, 16, 17, 18, 19, 13, 19, 15, 18]) {
			const scale = 2 ** (zoom - 16);
			for (const angle of [0, Math.PI / 2, Math.PI / 6]) {
				const groups = groupPins(
					pins,
					{
						...flat,
						project: ([metres]) => ({
							x: 195 + Math.cos(angle) * metres * scale,
							y: 422 + Math.sin(angle) * metres * scale * 0.5
						})
					},
					undefined,
					zoom >= 18
				);
				checkGroups(groups, pins);
				if (zoom <= 15) expect(groups).toHaveLength(1);
				if (zoom === 19) expect(groups).toHaveLength(3);
			}
		}
	});

	test('prevents chain collisions across spatial bucket boundaries', () => {
		const pins = Array.from({ length: 50 }, (_, id) =>
			building(id, 20 + (id % 10) * 35, 80 + Math.floor(id / 10) * 36)
		);
		const groups = groupPins(pins, flat, pins[25], true);
		checkGroups(groups, pins);
		expect(groups.length).toBeLessThan(pins.length);
	});
});

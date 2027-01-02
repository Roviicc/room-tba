import { describe, expect, test } from 'vitest';
import { waysOf, wayDetail, wayParts, wayTitle } from './trip.js';

const walk = (seconds: number, meters: number) =>
	({
		from: { name: 'A', lat: 14.16, lon: 121.24 },
		to: { name: 'B', lat: 14.17, lon: 121.25 },
		plan: { status: 'ok', route: { seconds, meters, coordinates: [] } }
	}) as unknown as Parameters<typeof waysOf>[0][number];
const ride = {
	kind: 'ride' as const,
	routeId: 'forestry',
	routeName: 'Forestry',
	color: '#16a34a',
	code: 'FR',
	fare: { regular: 14, discounted: 12 },
	boardStopName: 'Gate',
	alightStopName: 'Library',
	stopNames: ['Gate', 'Union', 'Library'],
	stopCount: 3,
	waitSeconds: 300,
	directionLabel: null,
	seconds: 480,
	meters: 2000,
	coordinates: []
};
const jeep: Parameters<typeof waysOf>[1] = {
	seconds: 600,
	legs: [
		{ kind: 'walk', seconds: 100, meters: 120, coordinates: [] },
		ride,
		{ kind: 'walk', seconds: 20, meters: 25, coordinates: [] }
	]
};

describe('the ways to make a trip', () => {
	test('come fastest first', () => {
		expect(waysOf([walk(1500, 1900)], jeep).map((way) => way.id)).toEqual(['jeep', 'walk']);
		expect(waysOf([walk(300, 400)], jeep).map((way) => way.id)).toEqual(['walk', 'jeep']);
	});

	test('with stops between are one walk, added up', () => {
		const [way] = waysOf([walk(300, 400), walk(240, 300)], null);
		expect(way).toMatchObject({ seconds: 540, meters: 700 });
		expect(way.legs).toHaveLength(2);
	});

	test('are none when one part has no path', () => {
		const lost = { ...walk(1, 1), plan: { status: 'no-route' as const } };
		expect(waysOf([walk(300, 400), lost], null)).toEqual([]);
	});

	test('say how long, with what, and for how much', () => {
		const [way] = waysOf([walk(1500, 1900)], jeep);
		expect(wayTitle(way)).toBe('10 min by jeep');
		expect(wayDetail(way)).toBe('Forestry, ₱14');
		// The last steps to the door are not a part worth a block.
		expect(wayParts(way).map((part) => part.kind)).toEqual(['walk', 'wait', 'ride']);
	});
});

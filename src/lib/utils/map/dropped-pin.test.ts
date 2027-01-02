import { describe, expect, test } from 'vitest';
import { directionsWith, droppedPinPath, formatSpot, parseSpot } from './dropped-pin.js';

const spot = { lat: 14.165123, lon: 121.241384 };

describe('dropped pin', () => {
	test('its address leads back to the same spot', () => {
		const at = new URL(droppedPinPath(spot), 'https://x.test').searchParams.get('at');
		expect(parseSpot(at)).toEqual({ lat: 14.16512, lon: 121.24138 });
		expect(formatSpot(spot)).toBe('14.16512, 121.24138');
	});

	test('anything else in the address is no spot', () => {
		for (const at of [null, '', '14.1', '14.1,', 'a,b', '91,10', '1,2,3']) {
			expect(parseSpot(at)).toBeNull();
		}
	});

	test('on a trip, only the chosen end changes', () => {
		const trip = new URL(
			'https://x.test/map/directions?from=dorm:1&fromName=Dorm&to=building:2&name=Hall'
		);
		const href = directionsWith('to', spot, 'Near the gate', trip);
		expect(Object.fromEntries(new URL(href, trip).searchParams)).toEqual({
			from: 'dorm:1',
			fromName: 'Dorm',
			to: '14.16512,121.24138',
			name: 'Near the gate'
		});
	});
});

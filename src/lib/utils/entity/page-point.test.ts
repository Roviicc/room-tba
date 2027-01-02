import { expect, test } from 'vitest';
import { pointOfPage } from './page-point.js';

test('a place page is a point to go to, other pages are not', () => {
	expect(pointOfPage('/map/rooms/12')).toBe('room:12');
	expect(pointOfPage('/map/colleges/1')).toBeNull();
	expect(pointOfPage('/map/trail?trail=peak-2')).toBeNull();
});

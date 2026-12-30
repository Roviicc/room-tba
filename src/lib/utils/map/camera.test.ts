import { describe, expect, test } from 'vitest';
import { buildingViewport, stepZoom, zoomRange } from './camera.js';

describe('visible campus map', () => {
	const canvas = { left: 0, top: 0, width: 390, height: 844 };
	test.each([672, 196, 136, 96])('keeps the label above the sheet at y = %i', (top) => {
		const { size, offset } = buildingViewport(canvas, { top, right: 390 }, true, 20);
		const y = canvas.height / 2 + offset[1];
		expect(y - 46).toBeGreaterThanOrEqual(0);
		expect(y + 16).toBeLessThanOrEqual(top - 20);
		expect(size).toEqual([390, top - 20]);
	});
	test('uses the exposed part of a canvas under a header beside a sidebar', () => {
		const { size, offset } = buildingViewport(
			{ left: 18, top: 64, width: 750, height: 960 },
			{ right: 426, top: 80 },
			false,
			0
		);
		expect(size).toEqual([342, 960]);
		expect(offset).toEqual([204, 0]);
	});
	test('steps from the pending zoom and respects fractional bounds', () => {
		const limits = zoomRange({
			getMinZoom: (constrained) => (constrained ? 14.55 : 13),
			getMaxZoom: () => 19
		});
		let zoom = 17;
		for (const delta of [1, 1, 1]) zoom = stepZoom(zoom, delta, limits);
		expect(zoom).toBe(19);
		for (let i = 0; i < 6; i++) zoom = stepZoom(zoom, -1, limits);
		expect(zoom).toBe(14.55);
		expect(stepZoom(zoom, 1, limits)).toBe(15.55);
	});
});

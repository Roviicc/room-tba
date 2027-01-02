import type { ExpressionSpecification } from 'maplibre-gl';

/** A flat line over a ring, as thick as the roads it follows. */
export const LINE_WIDTH: ExpressionSpecification = [
	'interpolate',
	['linear'],
	['zoom'],
	12,
	4,
	18,
	7
];
export const RING_WIDTH: ExpressionSpecification = [
	'interpolate',
	['linear'],
	['zoom'],
	12,
	7,
	18,
	11
];
export const LINE_ROUND = { 'line-cap': 'round', 'line-join': 'round' } as const;

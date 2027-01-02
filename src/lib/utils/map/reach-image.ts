import { WALK_KPH } from '#lib/constants/travel-modes.js';
import type { TravelGraph } from '#lib/utils/travel-graph/engine.js';
import { reachedPaths } from '#lib/utils/travel-graph/reach.js';
import { themeColor } from './theme-color.js';

/** How strongly each area shows, nearest first. WalkingPage's key matches. */
const REACH_ALPHA = { 5: 0.35, 10: 0.19, 15: 0.1 };
/** Each path reaches this far to its sides, so blocks fill in. */
const REACH_METERS = 24;

/**
 * The areas as one picture: thick strokes along every path in reach, drawn
 * flat and only then made see-through. Map lines would darken wherever two
 * of them cross.
 */
export function reachImage(
	graph: TravelGraph,
	seconds: Float64Array,
	origin: { lat: number; lng: number },
	minutes: readonly (keyof typeof REACH_ALPHA)[]
) {
	const radius = Math.max(...minutes) * 60 * (WALK_KPH / 3.6) + REACH_METERS;
	const latSpan = radius / 111_320;
	const lngSpan = latSpan / Math.cos((origin.lat * Math.PI) / 180);
	const size = 1400;
	const pixelsPerMeter = size / (radius * 2);
	const layer = () => {
		const canvas = document.createElement('canvas');
		canvas.width = size;
		canvas.height = size;
		return { canvas, ctx: canvas.getContext('2d') };
	};
	const out = layer();
	for (const limit of minutes.toSorted((x, y) => y - x)) {
		const area = layer();
		if (!area.ctx || !out.ctx) return null;
		area.ctx.strokeStyle = themeColor('pin-class');
		area.ctx.lineWidth = REACH_METERS * 2 * pixelsPerMeter;
		area.ctx.lineCap = 'round';
		area.ctx.lineJoin = 'round';
		area.ctx.beginPath();
		for (const path of reachedPaths(graph, seconds, limit * 60)) {
			for (const [i, [lng, lat]] of path.entries()) {
				const x = ((lng - origin.lng) / lngSpan + 1) * (size / 2);
				const y = (1 - (lat - origin.lat) / latSpan) * (size / 2);
				if (i === 0) area.ctx.moveTo(x, y);
				else area.ctx.lineTo(x, y);
			}
		}
		area.ctx.stroke();
		// A nearer area replaces what the farther one painted there.
		out.ctx.globalCompositeOperation = 'destination-out';
		out.ctx.globalAlpha = 1;
		out.ctx.drawImage(area.canvas, 0, 0);
		out.ctx.globalCompositeOperation = 'source-over';
		out.ctx.globalAlpha = REACH_ALPHA[limit];
		out.ctx.drawImage(area.canvas, 0, 0);
	}
	const west = origin.lng - lngSpan;
	const east = origin.lng + lngSpan;
	const north = origin.lat + latSpan;
	const south = origin.lat - latSpan;
	return {
		url: out.canvas.toDataURL(),
		coordinates: [
			[west, north],
			[east, north],
			[east, south],
			[west, south]
		] as [[number, number], [number, number], [number, number], [number, number]]
	};
}

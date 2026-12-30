import type { Map as CampusMap } from 'maplibre-gl';

type Pair = [number, number];
export type BuildingViewport = { offset: Pair; size: Pair; center?: Pair };

/** Sheet and canvas are viewport-relative. The canvas may start below a desktop header. */
export function buildingViewport(
	canvas: Pick<DOMRect, 'top' | 'left' | 'width' | 'height'>,
	sheet: Pick<DOMRect, 'top' | 'right'>,
	phone: boolean,
	creditsHeight: number
): BuildingViewport {
	const left = phone ? 0 : Math.max(0, sheet.right - canvas.left);
	const width = Math.max(0, canvas.width - left);
	const height = phone ? Math.max(0, sheet.top - canvas.top - creditsHeight) : canvas.height;
	// The pin label extends above its anchor. Reserve extra space for it in a shallow map.
	const label = phone ? Math.min(16, height / 6) : 0;
	return {
		size: [width, height],
		offset: [left / 2, (height - canvas.height) / 2 + label]
	};
}

export function zoomRange(map: Pick<CampusMap, 'getMinZoom' | 'getMaxZoom'>) {
	// MapLibre's configured minimum can be below the limit imposed by campus bounds.
	return { min: map.getMinZoom(true), max: map.getMaxZoom() };
}

export function stepZoom(current: number, delta: number, range: ReturnType<typeof zoomRange>) {
	return Math.max(range.min, Math.min(range.max, current + delta));
}

export function moveCamera(
	map: CampusMap,
	viewport: BuildingViewport | undefined,
	duration: number,
	options: { pitch?: number; zoom?: number } = {}
) {
	// Shift the optical center instead of panning across the campus bounds at low
	// zoom. The sheet owns this padding until it unmounts. After a drag, MapLibre
	// keeps the user's new center when zooming.
	map.easeTo({
		...options,
		...(viewport && {
			center: viewport.center,
			padding: {
				top: 0,
				left: Math.max(0, viewport.offset[0] * 2),
				right: 0,
				bottom: Math.max(0, -viewport.offset[1] * 2)
			}
		}),
		duration,
		easing: (t) => 1 - (1 - t) ** 3,
		easeId: 'campus-camera'
	});
}

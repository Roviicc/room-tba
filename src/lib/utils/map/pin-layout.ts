import {
	LABEL_ANCHORS,
	type LabelCandidate,
	type LabelRect,
	placeLabels
} from './map-label-declutter.js';
import { groupPins, zoomToSplit } from './map-pin-groups.js';

/** Zoom from which buildings and dorms say their name, and where the many
 * smaller places (shops, offices, orgs) show up and say theirs. */
export const LABEL_MIN_ZOOM = 15.5;
export const POI_MIN_ZOOM = 15.5;
export const POI_LABEL_MIN_ZOOM = 16.5;
/** ~110 offices and orgs stand on a few dozen buildings: closer in on phones. */
export const ORG_PINS_PHONE_MIN_ZOOM = 16.75;

/** Lower wins its place first. */
const PRIORITY: Record<string, number> = {
	building: 1,
	dorm: 1,
	private: 1,
	landmark: 2,
	establishment: 3,
	office: 4,
	organization: 5
};

export const pinTone = (pin: HTMLElement) =>
	Object.keys(PRIORITY).find((tone) => pin.classList.contains(tone)) ?? 'building';
const pinPriority = (pin: HTMLElement) =>
	pin.classList.contains('active') ? 0 : (PRIORITY[pinTone(pin)] ?? 6);

/** What covers the map, so no name hides behind it. */
const CHROME =
	'#search, .map-filter-chips, .map-controls-stack, .bottom-sheet, .map-card, .map-panel';

/** Pins standing on each other: one shows, and says how many there are. */
function groupStacked(root: HTMLElement, apart: boolean) {
	const groups = new Map<Element, HTMLElement[]>();
	// Stops stay on their line.
	const pins = [...root.querySelectorAll<HTMLElement>('.map-entity-pin:not(.stop)')];
	for (const pin of pins) {
		pin.classList.remove('in-group');
		pin.removeAttribute('data-count');
		pin.removeAttribute('aria-description');
	}
	if (apart) return groups;
	const visible = pins.filter((pin) => pin.getBoundingClientRect().width > 0);
	const stacked = groupPins(
		visible.map((pin) => ({
			rect: pin.getBoundingClientRect(),
			priority: pinPriority(pin),
			tone: pinTone(pin)
		}))
	);
	for (const [lead, members] of stacked) {
		const pin = visible[lead];
		const others = members.map((index) => visible[index]);
		for (const other of others) other.classList.add('in-group');
		pin.dataset.count = String(others.length + 1);
		pin.setAttribute('aria-description', `${others.length + 1} places close together`);
		groups.set(pin, [pin, ...others]);
	}
	return groups;
}

/**
 * Pin labels are HTML, so MapLibre's own collision never sees them. Gives each
 * the first free side of its pin and hides the ones with none; hovering still
 * shows them. Returns the pins that now speak for others.
 */
export function layoutPins(
	root: HTMLElement,
	{ apart }: { apart: boolean }
): Map<Element, HTMLElement[]> {
	const groups = groupStacked(root, apart);
	const labels: HTMLElement[] = [];
	const candidates: LabelCandidate[] = [];
	const pins: LabelRect[] = [];
	for (const pin of root.querySelectorAll<HTMLElement>('.map-entity-pin')) {
		const label = pin.querySelector<HTMLElement>('.pin-label');
		if (!label) continue;
		label.classList.remove(
			'pin-label--collided',
			...LABEL_ANCHORS.map((anchor) => `pin-label--${anchor}`)
		);
		const rect = pin.getBoundingClientRect();
		if (rect.width === 0 || pin.classList.contains('in-group')) continue;
		if (pin.dataset.count) {
			// Its count sticks out on the shoulder; names keep off that too.
			pins.push({
				left: rect.left + 16,
				right: rect.right + 8,
				top: rect.top - 9,
				bottom: rect.top + 7
			});
		}
		// Every pin is an obstacle, labelled or not.
		pins.push(rect);
		if (!label.classList.contains('persistent')) continue;
		const size = label.getBoundingClientRect();
		candidates.push({
			id: labels.push(label) - 1,
			priority: pinPriority(pin),
			width: size.width,
			height: size.height,
			pin: rect
		});
	}
	const chrome = [...document.querySelectorAll(CHROME)].map((el) => el.getBoundingClientRect());
	for (const [id, anchor] of placeLabels(candidates, pins, chrome, root.getBoundingClientRect())) {
		labels[id].classList.add(anchor ? `pin-label--${anchor}` : 'pin-label--collided');
	}
	return groups;
}

/** Where a group stands on screen, and the zoom that pulls it apart (null when
 * its places share one spot). */
export function groupSpot(pins: HTMLElement[], box: DOMRect, zoom: number) {
	const points = pins.map((pin) => {
		const rect = pin.getBoundingClientRect();
		return {
			x: (rect.left + rect.right) / 2 - box.left,
			y: (rect.top + rect.bottom) / 2 - box.top
		};
	});
	const middle = (axis: 'x' | 'y') =>
		points.reduce((sum, point) => sum + point[axis], 0) / points.length;
	return {
		center: [middle('x'), middle('y')] as [number, number],
		zoom: zoomToSplit(points, zoom)
	};
}

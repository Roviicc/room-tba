import { getDirectionsStore, getUserLocation } from '#lib/utils/context.js';
import { routeProgress } from '#lib/utils/travel-graph/journey.js';
import { currentStepIndex, journeySteps } from '#lib/utils/travel-graph/journey-steps.js';
import type { Way } from './trip.js';

/** Past this the rider is not on the drawn line any more. */
const OFF_ROUTE_METERS = 40;
/** Closer than this to the end reads as arrived. */
const ARRIVED_METERS = 15;

/** Where along a trip the rider is, and what comes next. */
export class Navigation {
	private directions = getDirectionsStore();
	private location = getUserLocation();

	constructor(
		private read: () => { way: Way; places: { name: string; lat: number; lon: number }[] }
	) {}

	way = $derived.by(() => this.read().way);
	steps = $derived.by(() => journeySteps(this.way, this.read().places.slice(1)));
	progress = $derived.by(() => {
		const coords = this.location.coords;
		return coords ? routeProgress(this.way, { lat: coords[1], lon: coords[0] }) : null;
	});
	index = $derived.by(() =>
		Math.max(
			currentStepIndex(this.steps, this.progress),
			Math.min(this.directions.reached, this.steps.length - 1)
		)
	);
	step = $derived.by(() => this.steps[this.index] ?? null);
	next = $derived.by(() => this.steps[this.index + 1] ?? null);

	/** The planned totals until the first fix lands. */
	remainingSeconds = $derived.by(() => this.progress?.remainingSeconds ?? this.way.seconds);
	remainingMeters = $derived.by(() => this.progress?.remainingMeters ?? this.way.meters);
	offRouteMeters = $derived.by(() => this.progress?.offRouteMeters ?? 0);
	offRoute = $derived.by(
		() => !this.directions.keepRoute && this.offRouteMeters > OFF_ROUTE_METERS
	);
	arrived = $derived.by(
		() =>
			(this.steps.length > 0 && this.directions.reached >= this.steps.length) ||
			(this.progress !== null && this.remainingMeters < ARRIVED_METERS)
	);

	advance = () => {
		this.directions.reached = this.index + 1;
	};
}

import type { getJeepRide, getWalkingRoute } from '#lib/functions/directions.remote.js';
import { formatDistance, formatDuration } from '#lib/utils/campus/campus-route.js';
import type { Journey, RideLeg } from '#lib/utils/travel-graph/journey.js';

type WalkPlan = Awaited<ReturnType<typeof getWalkingRoute>>;
type JeepRide = Awaited<ReturnType<typeof getJeepRide>>;

export type Way = Journey & { id: 'walk' | 'jeep' };

export const rideLegs = (way: Journey) =>
	way.legs.filter((leg): leg is RideLeg => leg.kind === 'ride');

/** The ways to make a trip, fastest first; one walk per pair of places. */
export function waysOf(walks: WalkPlan[], jeep: JeepRide): Way[] {
	const legs = walks.flatMap(({ plan }) =>
		plan.status === 'ok' ? [{ kind: 'walk' as const, ...plan.route }] : []
	);
	if (legs.length < walks.length || legs.length === 0) return [];
	const total = (key: 'seconds' | 'meters', parts: Journey['legs']) =>
		parts.reduce((sum, leg) => sum + leg[key], 0);
	const ways: Way[] = [
		{ id: 'walk', seconds: total('seconds', legs), meters: total('meters', legs), legs }
	];
	if (jeep) {
		ways.push({
			id: 'jeep',
			seconds: jeep.seconds,
			meters: total('meters', jeep.legs),
			legs: jeep.legs
		});
	}
	return ways.sort((a, b) => a.seconds - b.seconds);
}

/** "19 min walk", "About 12 min by jeep". */
export function wayTitle(way: Way): string {
	const time = formatDuration(way.seconds);
	return way.id === 'walk' ? `${time} walk` : `${time} by jeep`;
}

export function wayDetail(way: Way): string {
	if (way.id === 'walk') return formatDistance(way.meters);
	const rides = rideLegs(way);
	return [
		rides.map((leg) => leg.routeName).join(', then '),
		rides[0]?.fare && `₱${rides[0].fare.regular}`
	]
		.filter(Boolean)
		.join(', ');
}

/** One block per part of the trip, as wide as it is long. */
export function wayParts(way: Way) {
	const parts: { kind: 'walk' | 'wait' | 'ride'; seconds: number; color?: string }[] = [];
	for (const leg of way.legs) {
		if (leg.kind === 'walk') {
			if (leg.seconds >= 30) parts.push({ kind: 'walk', seconds: leg.seconds });
			continue;
		}
		parts.push({ kind: 'wait', seconds: leg.waitSeconds });
		parts.push({ kind: 'ride', seconds: leg.seconds - leg.waitSeconds, color: leg.color });
	}
	return parts;
}

/** Clock time of arrival: the "how long till" answer. */
export function arrivalLabel(seconds: number, now = new Date()): string {
	return new Date(now.getTime() + seconds * 1000).toLocaleTimeString('en-PH', {
		hour: 'numeric',
		minute: '2-digit'
	});
}

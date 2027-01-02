import { goto } from '$app/navigation';
import { page } from '$app/state';
import { getJeepRide, getWalkingRoute } from '#lib/functions/directions.remote.js';
import type { TripEnd } from '#lib/stores/new/map/DirectionsStore.svelte.js';
import { getUserLocation } from '#lib/utils/context.js';
import { directionsRequest, parsePoint } from './point.js';
import { waysOf } from './trip.js';

export const MAX_STOPS = 3;
export const YOUR_LOCATION = 'Your location';

/** A chosen point as the address holds it: "building:35" or "14.1,121.2". */
export type Choice = { point: string; name: string };

/** The trip in the address bar: where from, where to and the stops between. */
export class Trip {
	private location = getUserLocation();
	active = $derived(page.route.id === '/(app)/map/directions');
	private params = $derived(page.url.searchParams);

	/** A start the rider chose wins over where they are. */
	fixedStart = $derived(this.params.has('from'));
	ends = $derived(this.active ? directionsRequest(this.params, this.location.coords) : null);
	hasDestination = $derived(parsePoint(this.params.get('to')) !== null);
	hasStart = $derived(this.fixedStart || this.location.coords !== null);
	stops = $derived(
		this.params.getAll('via').flatMap((value) => {
			const [point, name] = value.split('|');
			const parsed = parsePoint(point, name);
			return parsed ? [{ point, name, parsed }] : [];
		})
	);
	wanted = $derived(this.params.get('mode'));

	startName = $derived(
		this.fixedStart
			? (this.params.get('fromName') ?? 'Starting point')
			: this.location.coords
				? YOUR_LOCATION
				: ''
	);
	destinationName = $derived(this.params.get('name') ?? (this.hasDestination ? 'Dropped pin' : ''));

	/** Every way there, and the named places it passes. Null until both ends are known. */
	async plan() {
		if (!this.ends) return null;
		const points = [this.ends.from, ...this.stops.map((stop) => stop.parsed), this.ends.to];
		const walks = await Promise.all(
			points.slice(1).map((to, i) => getWalkingRoute({ from: points[i], to }))
		);
		const jeep = this.stops.length === 0 ? await getJeepRide(this.ends) : null;
		const ways = waysOf(walks, jeep);
		return {
			places: [walks[0].from, ...walks.map((walk) => walk.to)],
			ways,
			selected: ways.find((way) => way.id === this.wanted) ?? ways[0] ?? null,
			problem: walks.find(({ plan }) => plan.status !== 'ok')?.plan.status ?? null
		};
	}

	private async change(edit: (params: URLSearchParams) => void) {
		const params = new URLSearchParams(page.url.search);
		edit(params);
		await goto(`/map/directions?${params}`, { replaceState: true });
	}

	/** Null for the start means "from where I am". */
	set(end: TripEnd, choice: Choice | null) {
		return this.change((params) => {
			if (end === 'via') {
				if (choice) params.append('via', `${choice.point}|${choice.name}`);
				return;
			}
			const [key, nameKey] = end === 'from' ? ['from', 'fromName'] : ['to', 'name'];
			if (!choice) {
				params.delete(key);
				params.delete(nameKey);
				return;
			}
			params.set(key, choice.point);
			params.set(nameKey, choice.name);
		});
	}

	setStops(stops: { point: string; name: string }[]) {
		return this.change((params) => {
			params.delete('via');
			for (const { point, name } of stops) params.append('via', `${point}|${name}`);
		});
	}

	choose(way: 'walk' | 'jeep') {
		return this.change((params) => params.set('mode', way));
	}

	swap() {
		const start = this.ends?.from;
		return this.change((params) => {
			const from =
				params.get('from') ?? (start && 'lat' in start ? `${start.lat},${start.lon}` : null);
			const fromName = this.startName;
			const to = params.get('to');
			const name = this.destinationName;
			const put = (key: string, value: string | null) =>
				value ? params.set(key, value) : params.delete(key);
			put('from', to);
			put('fromName', to && name);
			put('to', from);
			put('name', from && fromName);
			const stops = params.getAll('via').reverse();
			params.delete('via');
			for (const stop of stops) params.append('via', stop);
		});
	}
}

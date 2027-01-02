<script lang="ts">
	import { ImageSource, Marker, RasterLayer } from 'svelte-maplibre';
	import MinutePin from '#lib/components/map/MinutePin.svelte';
	import TripPin from '#lib/components/map/TripPin.svelte';
	import {
		ENDPOINT_SNAP_TOLERANCE_METERS,
		WALK_KPH,
		WALK_LIMITS
	} from '#lib/constants/travel-modes.js';
	import { getCampusSpots } from '#lib/functions/campus.remote.js';
	import type { ReachedPlace } from '#lib/stores/new/map/map-stores.svelte.js';
	import { distanceMeters } from '#lib/utils/campus/campus-route.js';
	import { getMapStore, getThemeStore, getTravelTimeStore } from '#lib/utils/context.js';
	import { reachImage } from '#lib/utils/map/reach-image.js';
	import { dijkstra, nearestNodeIndex, type TravelGraph } from '#lib/utils/travel-graph/engine.js';
	import { loadTravelGraph } from '#lib/utils/travel-graph/load.js';

	/** Walking time on the map: areas in reach, and minutes to each building. */
	const travelTime = getTravelTimeStore();
	const map = getMapStore();
	const theme = getThemeStore();

	// One run over the path network gives the time to every building and dorm,
	// and the areas.
	let reach = $state.raw<{ graph: TravelGraph; seconds: Float64Array } | null>(null);
	$effect(() => {
		const origin = travelTime.origin;
		void travelTime.attempt;
		reach = null;
		if (!origin) return;
		let stale = false;
		travelTime.status = 'loading';
		Promise.all([loadTravelGraph(), getCampusSpots()])
			.then(([graph, spots]) => {
				if (stale) return;
				const start = nearestNodeIndex(graph, origin.lat, origin.lng);
				const gap = distanceMeters(
					{ lat: origin.lat, lon: origin.lng },
					{ lat: graph.lat[start], lon: graph.lng[start] }
				);
				if (gap > ENDPOINT_SNAP_TOLERANCE_METERS) {
					travelTime.status = 'outside';
					travelTime.reached = [];
					return;
				}
				const { seconds } = dijkstra(graph, start, 'walk');
				travelTime.reached = spots
					.flatMap(({ kind, name, lat, lon }): ReachedPlace[] => {
						if ((kind !== 'building' && kind !== 'dorm') || lat === null || lon === null) return [];
						const time = seconds[nearestNodeIndex(graph, lat, lon)];
						if (time > Math.max(...WALK_LIMITS) * 60) return [];
						return [{ kind, name, lat, lng: lon, minutes: Math.max(1, Math.round(time / 60)) }];
					})
					.sort((a, b) => a.minutes - b.minutes || a.name.localeCompare(b.name));
				reach = { graph, seconds };
				travelTime.status = 'ready';
			})
			.catch(() => {
				if (!stale) travelTime.status = 'error';
			});
		return () => {
			stale = true;
		};
	});

	const limit = $derived(travelTime.limit);
	const picture = $derived.by(() => {
		void theme.resolved;
		return (
			reach &&
			travelTime.origin &&
			reachImage(
				reach.graph,
				reach.seconds,
				travelTime.origin,
				WALK_LIMITS.filter((minutes) => minutes <= limit)
			)
		);
	});

	$effect(() => {
		const origin = travelTime.origin;
		if (!reach || !origin) return;
		const radius = limit * 60 * (WALK_KPH / 3.6) * 0.8;
		const latSpan = radius / 111_320;
		const lngSpan = latSpan / Math.cos((origin.lat * Math.PI) / 180);
		map.fitBeside([
			[origin.lng - lngSpan, origin.lat - latSpan],
			[origin.lng + lngSpan, origin.lat + latSpan]
		]);
	});

	// Minute labels, nearest first. One with no room is a dot, and a dot that
	// would sit on a label is left out.
	const shown = $derived(travelTime.reached.filter((place) => place.minutes <= limit));
	let crowded = $state.raw(new Map<ReachedPlace, 'dot' | 'hidden'>());
	$effect(() => {
		const instance = map.getRawInstance();
		const places = shown;
		if (!instance) return;
		const sort = () => {
			const labels: { x: number; y: number }[] = [];
			const near = (at: { x: number; y: number }, width: number, height: number) =>
				labels.some(
					(label) => Math.abs(label.x - at.x) < width && Math.abs(label.y - at.y) < height
				);
			const tight = places.flatMap((place) => {
				const at = instance.project([place.lng, place.lat]);
				if (near(at, 50, 27)) return [{ place, at }];
				labels.push(at);
				return [];
			});
			crowded = new Map(tight.map(({ place, at }) => [place, near(at, 31, 19) ? 'hidden' : 'dot']));
		};
		sort();
		instance.on('moveend', sort);
		return () => {
			instance.off('moveend', sort);
		};
	});
</script>

{#if travelTime.origin && !travelTime.choosing}
	{#if picture}
		{#key picture.url}
			<ImageSource url={picture.url} coordinates={picture.coordinates}>
				<RasterLayer paint={{ 'raster-fade-duration': 0 }} />
			</ImageSource>
		{/key}
	{/if}
	{#if travelTime.origin.label !== 'Your location'}
		<Marker lngLat={[travelTime.origin.lng, travelTime.origin.lat]} anchor="bottom">
			<TripPin last label={travelTime.origin.label} size="medium" />
		</Marker>
	{/if}
	{#each shown as place (`${place.kind}:${place.name}`)}
		<Marker lngLat={[place.lng, place.lat]}>
			<MinutePin {place} crowded={crowded.get(place)} />
		</Marker>
	{/each}
{/if}

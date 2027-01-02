<script lang="ts">
	import type { Feature, LineString } from 'geojson';
	import { GeoJSON, LineLayer, Marker } from 'svelte-maplibre';
	import TripPin from '#lib/components/map/TripPin.svelte';
	import { ENDPOINT_SNAP_TOLERANCE_METERS } from '#lib/constants/travel-modes.js';
	import type { MeasureSummaries } from '#lib/stores/new/map/map-stores.svelte.js';
	import { distanceMeters } from '#lib/utils/campus/campus-route.js';
	import { getMeasureRouteStore, getThemeStore } from '#lib/utils/context.js';
	import { LINE_ROUND, LINE_WIDTH, RING_WIDTH } from '#lib/utils/map/line-style.js';
	import { themeColor } from '#lib/utils/map/theme-color.js';
	import {
		nearestNodeIndex,
		shortestPath,
		type TravelGraph,
		type TravelMode
	} from '#lib/utils/travel-graph/engine.js';
	import { loadTravelGraph } from '#lib/utils/travel-graph/load.js';

	/** A measured route: numbered points, and the paths between them. */
	const measure = getMeasureRouteStore();
	const theme = getThemeStore();
	const colors = $derived.by(() => {
		void theme.resolved;
		return {
			line: themeColor('pin-class'),
			ring: themeColor('pin-ring'),
			missing: themeColor('line-strong')
		};
	});

	const MODES: TravelMode[] = ['walk', 'cycle', 'drive'];

	function measureOn(graph: TravelGraph, points: typeof measure.waypoints) {
		const outside = points.some((point) => {
			const node = nearestNodeIndex(graph, point.lat, point.lng);
			return (
				distanceMeters(
					{ lat: point.lat, lon: point.lng },
					{ lat: graph.lat[node], lon: graph.lng[node] }
				) > ENDPOINT_SNAP_TOLERANCE_METERS
			);
		});
		const routes = Object.fromEntries(
			MODES.map((mode) => {
				// Cars and bikes skip nodes they cannot leave, so a tap beside a
				// footpath still measures along the nearest road.
				const nodes = points.map((point) => nearestNodeIndex(graph, point.lat, point.lng, mode));
				return [mode, nodes.slice(1).map((node, i) => shortestPath(graph, nodes[i], node, mode))];
			})
		) as Record<TravelMode, ReturnType<typeof shortestPath>[]>;
		return { outside, routes };
	}

	let found = $state.raw<ReturnType<typeof measureOn> | null>(null);
	$effect(() => {
		const points = measure.waypoints;
		if (points.length === 0) {
			found = null;
			return;
		}
		let stale = false;
		loadTravelGraph()
			.then((graph) => {
				if (stale) return;
				found = measureOn(graph, points);
				measure.outside = found.outside;
				const { routes } = found;
				const legs = (mode: TravelMode) =>
					routes[mode].map((leg) => leg && { seconds: leg.seconds, meters: leg.meters });
				measure.setResults({
					walk: legs('walk'),
					cycle: legs('cycle'),
					drive: legs('drive')
				} satisfies MeasureSummaries);
			})
			.catch(() => {
				if (!stale) measure.loadFailed = true;
			});
		return () => {
			stale = true;
		};
	});

	/** A stretch this way of going cannot use is still shown, as a walk. */
	const lines = $derived.by(() => {
		const routes = found?.routes;
		const features = (missing: boolean): Feature<LineString>[] =>
			routes?.[measure.mode].flatMap((leg, i) => {
				const drawn = missing ? !leg && routes.walk[i] : leg;
				return drawn && drawn.coordinates.length > 1
					? [
							{
								type: 'Feature' as const,
								properties: {},
								geometry: { type: 'LineString' as const, coordinates: drawn.coordinates }
							}
						]
					: [];
			}) ?? [];
		return { route: features(false), missing: features(true) };
	});
</script>

{#if measure.active}
	<GeoJSON data={{ type: 'FeatureCollection', features: lines.route }}>
		<LineLayer
			layout={LINE_ROUND}
			paint={{ 'line-color': colors.ring, 'line-width': RING_WIDTH }}
		/>
		<LineLayer
			layout={LINE_ROUND}
			paint={{ 'line-color': colors.line, 'line-width': LINE_WIDTH }}
		/>
	</GeoJSON>
	<GeoJSON data={{ type: 'FeatureCollection', features: lines.missing }}>
		<LineLayer
			layout={LINE_ROUND}
			paint={{
				'line-color': colors.missing,
				'line-width': LINE_WIDTH,
				'line-dasharray': [1, 2]
			}}
		/>
	</GeoJSON>
	{#each measure.waypoints as point, i (i)}
		<Marker lngLat={[point.lng, point.lat]} anchor="bottom">
			<TripPin
				number={i + 1}
				label={point.label}
				size={measure.selected === i ? 'chosen' : 'medium'}
				onclick={() => measure.select(i)}
			/>
		</Marker>
	{/each}
{/if}

<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { Feature } from 'geojson';
	import { CircleLayer, GeoJSON, LineLayer, SymbolLayer } from 'svelte-maplibre';
	import MapEntityPin from '#lib/components/map/MapEntityPin.svelte';
	import PinGlyph from '#lib/components/map/PinGlyph.svelte';
	import jeepneyGeometries from '#lib/constants/map/jeepney-geometries.json';
	import {
		resolveRouteGeometry,
		type StoredRouteGeometry
	} from '#lib/constants/map/jeepney-routes.js';
	import { getTransitRoute, getTransitRoutes } from '#lib/functions/transit.remote.js';
	import { getJeepStore, getLayersStore, getMapStore, getThemeStore } from '#lib/utils/context.js';
	import { LINE_ROUND } from '#lib/utils/map/line-style.js';
	import { themeColor } from '#lib/utils/map/theme-color.js';
	import { type Position, stopArrows } from '#lib/utils/transit/route-arrows.js';
	import { orientRoute, reverseLine } from '#lib/utils/transit/transit-direction.js';
	import { awayStops, boardableStops, routeDisplay } from '#lib/utils/transit/transit-display.js';
	import { transitRouteKind, transitStopNoun } from '#lib/utils/transit/transit-route-kind.js';

	/**
	 * Jeeps on the map: every campus route while choosing one and around an open
	 * stop, and the open route with its stops. A route page has the map to itself.
	 */
	const jeeps = getJeepStore();
	const layers = getLayersStore();
	const map = getMapStore();
	const theme = getThemeStore();

	const view = $derived(page.route.id?.split('/map/transit')[1]);
	const listing = $derived(view === '');
	const openId = $derived(view ? (page.params.route ?? null) : null);
	const atStop = $derived(Boolean(page.params.stop && openId));
	const reversed = $derived(page.url.searchParams.get('dir') === 'reverse');
	const network = $derived(listing || atStop || (layers.jeeps && openId === null));
	// Read as they arrive rather than awaited: the map draws what it has.
	const routes = $derived(network || openId ? getTransitRoutes().current : undefined);
	const listed = $derived(openId ? getTransitRoute(openId).current : undefined);
	const ring = $derived.by(() => {
		void theme.resolved;
		return themeColor('pin-ring');
	});

	const geometries = jeepneyGeometries as Record<string, StoredRouteGeometry | undefined>;
	// Lengths are in line widths; the round caps add one more.
	const DASHES: Record<string, number[] | undefined> = {
		dashed: [3, 2.25],
		dotted: [0, 2.1],
		'dash-dot': [4, 2, 0, 2]
	};

	const stopPath = (routeId: string, index: number) =>
		`/map/transit/${encodeURIComponent(routeId)}/${index + 1}`;

	/** A filled chevron pointing north, drawn once, small and white in the line. */
	const ARROW = 'jeepney-arrow';
	$effect(() => {
		const instance = map.getRawInstance();
		if (!instance || !openId || instance.hasImage(ARROW)) return;
		const size = 48;
		const canvas = document.createElement('canvas');
		canvas.width = size;
		canvas.height = size;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		ctx.fillStyle = '#fff';
		ctx.beginPath();
		ctx.moveTo(size / 2, 6);
		ctx.lineTo(size - 8, size - 8);
		ctx.lineTo(size / 2, size - 18);
		ctx.lineTo(8, size - 8);
		ctx.closePath();
		ctx.fill();
		instance.addImage(ARROW, ctx.getImageData(0, 0, size, size));
	});
</script>

{#snippet stopPin(
	stop: { name: string; lat: number; lon: number },
	color: string,
	props: {
		active?: boolean;
		balloon?: 'chosen' | 'medium';
		label?: boolean;
		said?: string;
		href?: string;
	}
)}
	<MapEntityPin
		lngLat={[stop.lon, stop.lat]}
		tone="stop"
		label={stop.name}
		ariaLabel={props.said}
		{color}
		active={props.active}
		balloon={props.balloon}
		labelVisible={props.label}
		onclick={props.href ? () => void goto(props.href ?? '') : undefined}
	>
		<PinGlyph name="jeep" size={17} />
	</MapEntityPin>
{/snippet}

{#if routes}
	<!-- Together, so the open route stays over the others. -->
	{#key `${network}:${openId}`}
		{#if network}
			{@const drawn = routes.filter(
				(route) => transitRouteKind(route) === 'campus' && route.id !== openId
			)}
			{#each drawn as route (route.id)}
				{@const look = routeDisplay(route)}
				{@const dash = DASHES[look.line]}
				<GeoJSON
					data={resolveRouteGeometry(route, geometries).line ?? {
						type: 'FeatureCollection',
						features: []
					}}
				>
					<LineLayer layout={LINE_ROUND} paint={{ 'line-color': ring, 'line-width': 8 }} />
					<LineLayer
						layout={LINE_ROUND}
						paint={{
							'line-color': look.color,
							'line-width': 4,
							...(dash ? { 'line-dasharray': dash } : {})
						}}
					/>
				</GeoJSON>
			{/each}
			<GeoJSON
				data={{
					type: 'FeatureCollection',
					features: drawn.flatMap((route) =>
						boardableStops(route).map((stop, index): Feature => ({
							type: 'Feature',
							properties: { color: routeDisplay(route).color, path: stopPath(route.id, index) },
							geometry: { type: 'Point', coordinates: [stop.lon, stop.lat] }
						}))
					)
				}}
			>
				<CircleLayer
					minzoom={15}
					hoverCursor="pointer"
					paint={{
						'circle-radius': 4.5,
						'circle-color': '#ffffff',
						'circle-stroke-color': ['get', 'color'],
						'circle-stroke-width': 2.5
					}}
					onclick={(event) => {
						const path = event.features[0]?.properties?.path;
						if (path) void goto(path);
					}}
				/>
			</GeoJSON>
		{/if}
		{#if openId && listed}
			{@const route = orientRoute(listed, reversed)}
			{@const look = routeDisplay(route)}
			{@const line = reversed ? reverseLine(listed.geometry.line) : listed.geometry.line}
			<!-- A line that only joins the stops must not look like a road. -->
			{@const loose = listed.geometry.source === 'stops-only'}
			{#if line}
				<GeoJSON data={line}>
					<LineLayer
						layout={LINE_ROUND}
						paint={{
							'line-color': ring,
							'line-width': 11,
							'line-opacity': loose ? 0.55 : 0.95,
							...(loose ? { 'line-dasharray': [0.95, 0.95] } : {})
						}}
					/>
					<LineLayer
						layout={LINE_ROUND}
						paint={{
							'line-color': look.color,
							'line-width': 7,
							'line-opacity': loose ? 0.55 : 0.95,
							...(loose ? { 'line-dasharray': [1.5, 1.5] } : {})
						}}
					/>
				</GeoJSON>
				<GeoJSON
					data={{
						type: 'FeatureCollection',
						features: stopArrows(line.coordinates as Position[], route.stops).map(
							(arrow): Feature => ({
								type: 'Feature',
								properties: { bearing: arrow.bearing },
								geometry: { type: 'Point', coordinates: [arrow.lon, arrow.lat] }
							})
						)
					}}
				>
					<SymbolLayer
						layout={{
							'icon-image': ARROW,
							'icon-size': 0.28,
							'icon-rotate': ['get', 'bearing'],
							'icon-rotation-alignment': 'map',
							'icon-allow-overlap': true,
							'icon-ignore-placement': true
						}}
					/>
				</GeoJSON>
			{/if}
			{@const count = route.stops.length}
			{@const query = reversed ? '?dir=reverse' : ''}
			{#each boardableStops(route) as stop, i (i)}
				{@const index = reversed ? count - 1 - i : i}
				{@const chosen = Number(page.params.stop) - 1}
				<!-- A loop ends on the stop it started from. -->
				{@const selected =
					atStop &&
					(chosen === index ||
						(i === 0 && count > boardableStops(route).length && chosen === count - 1 - index))}
				{@render stopPin(stop, look.color, {
					active:
						selected ||
						(!atStop && jeeps.near[0]?.routeId === openId && jeeps.near[0].stopIndex === i),
					balloon: selected ? 'chosen' : 'medium',
					label: !atStop,
					said: `${transitStopNoun(route)} ${i + 1}: ${stop.name}`,
					href: stopPath(openId, index) + query
				})}
			{/each}
		{/if}
	{/key}
	{#if listing && jeeps.tab === 'near'}
		{#each jeeps.near as { routeId, stopIndex } (routeId)}
			{@const route = routes.find((entry) => entry.id === routeId)}
			{#if route}
				{@render stopPin(route.stops[stopIndex], routeDisplay(route).color, {
					active: true,
					balloon: 'medium',
					href: stopPath(routeId, stopIndex)
				})}
			{/if}
		{/each}
	{:else if listing && jeeps.tab === 'away'}
		{#each awayStops(routes) as stop (`${stop.lat},${stop.lon}`)}
			{@render stopPin(stop, 'var(--theme-pin-place)', { active: true, balloon: 'medium' })}
		{/each}
	{/if}
{/if}

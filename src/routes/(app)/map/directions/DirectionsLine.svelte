<script lang="ts">
	import type { ExpressionSpecification } from 'maplibre-gl';
	import { GeoJSON, LineLayer, Marker } from 'svelte-maplibre';
	import TripPin from '#lib/components/map/TripPin.svelte';
	import { getDirectionsStore, getThemeStore } from '#lib/utils/context.js';
	import { themeColor } from '#lib/utils/map/theme-color.js';
	import type { Way } from './trip.js';
	import { Trip } from './trip.svelte.js';

	/** The trip on the map: the chosen way, the other one in grey, its ends. */
	const trip = new Trip();
	const directions = getDirectionsStore();
	const theme = getThemeStore();

	const colors = $derived.by(() => {
		void theme.resolved;
		return { you: themeColor('you'), walk: themeColor('pin-class'), ring: themeColor('pin-ring') };
	});

	const lines = (way: Way, kind: 'walk' | 'ride') => ({
		type: 'FeatureCollection' as const,
		features: way.legs
			.filter((leg) => leg.kind === kind && leg.coordinates.length > 1)
			.map((leg) => ({
				type: 'Feature' as const,
				properties: { color: leg.kind === 'ride' ? leg.color : null },
				geometry: { type: 'LineString' as const, coordinates: leg.coordinates }
			}))
	});
	/** A flat line over a ring, as thick as the roads it follows. */
	const WIDTH: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 12, 4, 18, 7];
	const RING: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 12, 7, 18, 11];
	const ROUND = { 'line-cap': 'round', 'line-join': 'round' } as const;
</script>

{#if trip.ends}
	<svelte:boundary>
		{#snippet pending()}{/snippet}
		{#snippet failed()}{/snippet}
		{@const plan = await trip.plan()}
		{#if plan?.selected}
			{@const way = plan.selected}
			{@const withRide = way.id === 'jeep'}
			{#if !directions.navigating}
				{#each plan.ways.filter((other) => other !== way) as other (other.id)}
					{#each ['walk', 'ride'] as const as kind (kind)}
						<GeoJSON data={lines(other, kind)}>
							<LineLayer
								layout={ROUND}
								paint={{ 'line-color': '#5f6b78', 'line-width': RING, 'line-opacity': 0.3 }}
							/>
							<LineLayer
								layout={ROUND}
								paint={{ 'line-color': '#8e9aa8', 'line-width': WIDTH, 'line-opacity': 0.9 }}
								onclick={() => void trip.choose(other.id)}
							/>
						</GeoJSON>
					{/each}
				{/each}
			{/if}
			<GeoJSON data={lines(way, 'ride')}>
				<LineLayer layout={ROUND} paint={{ 'line-color': colors.ring, 'line-width': RING }} />
				<LineLayer layout={ROUND} paint={{ 'line-color': ['get', 'color'], 'line-width': WIDTH }} />
			</GeoJSON>
			<!-- A walk is the app's maroon. Beside a ride in its own route color the
			     walking parts turn into blue dots, the way transit maps mark them. -->
			{#key withRide}
				<GeoJSON data={lines(way, 'walk')}>
					<LineLayer
						layout={ROUND}
						paint={{
							'line-color': colors.ring,
							'line-width': RING,
							...(withRide ? { 'line-dasharray': [0, 1.08] } : {})
						}}
					/>
					<LineLayer
						layout={ROUND}
						paint={{
							'line-color': withRide ? colors.you : colors.walk,
							'line-width': WIDTH,
							...(withRide ? { 'line-dasharray': [0, 1.7] } : {})
						}}
					/>
				</GeoJSON>
			{/key}
		{/if}
		{#if plan}
			{#if trip.fixedStart}
				<Marker lngLat={[plan.places[0].lon, plan.places[0].lat]}>
					<div class="start" role="img" aria-label={`Start: ${plan.places[0].name}`}></div>
				</Marker>
			{/if}
			{#each plan.places.slice(1) as place, i (`${place.lat},${place.lon}:${i}`)}
				{@const last = i === plan.places.length - 2}
				<Marker lngLat={[place.lon, place.lat]} anchor="bottom">
					<TripPin label={place.name} {last} number={plan.places.length > 2 ? i + 1 : undefined} />
				</Marker>
			{/each}
		{/if}
	</svelte:boundary>
{/if}

<style>
	.start {
		box-sizing: border-box;
		width: 1.125rem;
		height: 1.125rem;
		border: 3px solid var(--theme-pin-class);
		border-radius: 50%;
		background: var(--theme-pin-ring);
		box-shadow: 0 1px 4px rgb(26 13 13 / 0.3);
	}
</style>

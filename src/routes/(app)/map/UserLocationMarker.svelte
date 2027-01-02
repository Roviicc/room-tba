<script lang="ts">
	import { getUserLocation } from '#lib/utils/context.js';
	import type { Marker as MapLibreMarker } from 'maplibre-gl';
	import { FillLayer, GeoJSON, LineLayer, Marker } from 'svelte-maplibre';
	import { describeLocationFix, metersToLngLatCircle } from '#lib/utils/geolocation.js';
	import { themeColor } from '#lib/utils/map/theme-color.js';
	const userLocation = getUserLocation();

	/** The circle someone is somewhere in, while the fix is rough. */
	const rough = $derived(
		describeLocationFix(userLocation.accuracyMeters).level === 'approximate'
			? userLocation.accuracyMeters
			: null
	);

	let marker = $state<MapLibreMarker | undefined>();

	$effect(() => {
		marker?.setRotationAlignment('map');
	});
</script>

{#if userLocation.coords}
	{#if rough !== null}
		{@const color = themeColor('you')}
		<GeoJSON data={metersToLngLatCircle(userLocation.coords, rough)}>
			<FillLayer paint={{ 'fill-color': color, 'fill-opacity': 0.12 }} />
			<LineLayer paint={{ 'line-color': color, 'line-width': 1.5, 'line-opacity': 0.45 }} />
		</GeoJSON>
	{/if}
	<Marker lngLat={userLocation.coords} bind:marker>
		<div class="relative z-[70] grid h-4 w-4 place-items-center">
			{#if userLocation.heading !== null}
				<span
					class="user-location-cone pointer-events-none absolute top-1/2 left-1/2 h-18 w-18 -translate-1/2 rounded-full"
					style:--cone-rotation="{userLocation.heading}deg"
					aria-hidden="true"
				></span>
			{/if}
			<span class="user-location-pin relative h-4 w-4 rounded-full"></span>
		</div>
	</Marker>
{/if}

<style>
	.user-location-pin {
		background-color: var(--theme-you);
		border: 3px solid white;
		box-sizing: border-box;
		box-shadow: 0 0 4px rgba(0, 0, 0, 0.3);
	}

	.user-location-cone {
		background: conic-gradient(from -35deg, rgb(66 133 244 / 0.5) 0deg 70deg, transparent 70deg);
		mask-image: radial-gradient(circle, #000 15%, transparent 70%);
		rotate: var(--cone-rotation, 0deg);
		transition: rotate 200ms linear;
	}

	@media (prefers-reduced-motion: reduce) {
		.user-location-cone {
			transition: none;
		}
	}
</style>

<script lang="ts">
	import { untrack } from 'svelte';
	import { CAMPUS_DEFAULT_CAMERA, CAMPUS_MAX_BOUNDS } from '#lib/constants/map/terrain.js';
	import { MapLibre, RasterLayer, RasterTileSource } from 'svelte-maplibre';
	import { PUBLIC_MAPTILER_KEY } from '$app/env/public';
	import BuildingMarkers from './BuildingMarkers.svelte';
	import OrgMarkers from './OrgMarkers.svelte';
	import PlaceMarkers from './PlaceMarkers.svelte';
	import DormMarkers from './DormMarkers.svelte';
	import TransitRouteLine from './TransitRouteLine.svelte';
	import TrailLine from './TrailLine.svelte';
	import DirectionsLine from './directions/DirectionsLine.svelte';
	import MapEntityPin from '#lib/components/map/MapEntityPin.svelte';
	import PinGlyph from '#lib/components/map/PinGlyph.svelte';
	import * as maplibre from 'maplibre-gl';
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
	import {
		getMapEditStore,
		getMapStore,
		getMapTypeStore,
		getSearchInfo,
		getSheetStore,
		getThemeStore
	} from '#lib/utils/context.js';
	import { mapView } from '#lib/utils/map/map-filters.js';
	import { syncBasemapPalette } from '#lib/utils/map/map-basemap-palette.js';
	import { groupSpot, layoutPins } from '#lib/utils/map/pin-layout.js';
	import UserLocationMarker from './UserLocationMarker.svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	maplibre.setWorkerUrl(workerUrl);
	const map = getMapStore();
	const mapEdit = getMapEditStore();
	const searchInfo = getSearchInfo();
	const theme = getThemeStore();
	const mapType = getMapTypeStore();
	const satellite = $derived(mapType.type === 'satellite');

	const sheet = getSheetStore();
	let container = $state<HTMLDivElement | null>(null);
	/** One place, or a trip, is the point: the rest step back to dots. */
	const othersAsDots = $derived.by(() => {
		const view = mapView(page.route.id);
		if (view === 'trip') return page.url.searchParams.has('to');
		return view === 'place' && searchInfo.hasActiveResult();
	});
	let pinGroups = new Map<Element, HTMLElement[]>();
	let frame = 0;

	function arrangePins() {
		cancelAnimationFrame(frame);
		frame = requestAnimationFrame(() => {
			if (container) pinGroups = layoutPins(container, { apart: othersAsDots || mapEdit.enabled });
		});
	}

	$effect(() => {
		const instance = map.getRawInstance();
		if (!instance) return;
		// Reads the theme, so changing it paints the map again.
		const resolved = theme.resolved;
		const palette = syncBasemapPalette(instance, () => resolved);
		instance.on('moveend', arrangePins);
		return () => {
			palette.stop();
			instance.off('moveend', arrangePins);
			cancelAnimationFrame(frame);
		};
	});

	// Pins come and go without the map moving: another filter, more data.
	$effect(() => {
		if (!container) return;
		void [othersAsDots, mapEdit.enabled, sheet.top, searchInfo.queryValue];
		arrangePins();
		const added = new MutationObserver(arrangePins);
		added.observe(container, { childList: true, subtree: true });
		return () => added.disconnect();
	});

	// The sheet says where it rests once it has measured itself; the first
	// flight only had an estimate.
	$effect(() => {
		if (sheet.top > 0 && searchInfo.hasActiveResult()) untrack(() => map.repad());
	});

	/** Ahead of the pin's own handler: a counted pin is several places. */
	function onPress(event: MouseEvent | KeyboardEvent) {
		if (event instanceof KeyboardEvent && event.key !== 'Enter' && event.key !== ' ') return;
		const pin = (event.target as Element).closest('.map-entity-pin');
		const pins = pin && pinGroups.get(pin);
		const instance = map.getRawInstance();
		if (!pins || !instance) return;
		const box = instance.getContainer().getBoundingClientRect();
		const { center, zoom } = groupSpot(pins, box, instance.getZoom());
		if (zoom === null) return;
		event.preventDefault();
		event.stopPropagation();
		instance.easeTo({ center: instance.unproject(center), zoom, duration: 600 });
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={container}
	class="map-container absolute inset-0 z-0"
	class:others-as-dots={othersAsDots}
	onclickcapture={onPress}
	onkeydowncapture={onPress}
>
	<MapLibre
		bind:map={() => map.getRawInstance(), (instance) => map.setRawInstance(instance)}
		{...map.options}
		onload={(instance) => map.setZoomLevel(instance.getZoom())}
		onzoom={(event) => map.setZoomLevel(event.target.getZoom())}
		onclick={(event) => map.pickPin(event.lngLat)}
		oncontextmenu={({ lngLat }) => {
			if (!mapEdit.enabled) return;
			map.draftPin = { lat: lngLat.lat, lon: lngLat.lng };
			goto(resolve('map/add-event'));
		}}
		style="https://tiles.openfreemap.org/styles/positron"
		class="map"
	>
		{#if satellite}
			<RasterTileSource
				url={`https://api.maptiler.com/tiles/satellite-v2/tiles.json?key=${PUBLIC_MAPTILER_KEY}`}
			>
				<RasterLayer beforeLayerType="symbol" />
			</RasterTileSource>
		{/if}
		<UserLocationMarker />
		{#if map.draftPin}
			<MapEntityPin
				active
				label={page.url.pathname.endsWith('/add-event') ||
				page.url.searchParams.get('type') === 'event'
					? 'New event'
					: 'New place'}
				tone="landmark"
				lngLat={[map.draftPin?.lon ?? 0, map.draftPin?.lat ?? 0]}
			>
				<PinGlyph name="landmark" size={17} />
			</MapEntityPin>
		{/if}
		<TransitRouteLine />
		<TrailLine />
		<DirectionsLine />
		<BuildingMarkers />
		<DormMarkers />
		<OrgMarkers />
		<PlaceMarkers />
	</MapLibre>
</div>

<style>
	:global(.map) {
		height: 100%;
	}

	.map-container {
		background: var(--theme-soft);
	}

	/* The credits have a line of their own. */
	.map-container :global(.maplibregl-ctrl-attrib) {
		display: none;
	}

	.map-container :global(.maplibregl-marker:has(.map-entity-pin.sponsored)) {
		z-index: 2;
	}
</style>

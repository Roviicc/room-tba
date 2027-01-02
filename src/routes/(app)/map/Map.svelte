<script lang="ts">
	import { untrack } from 'svelte';
	import { CAMPUS_DEFAULT_CAMERA, CAMPUS_MAX_BOUNDS } from '#lib/constants/map/terrain.js';
	import { BUILDING_3D_LAYER_ID, isMap2DPitch } from '#lib/constants/map/dimension.js';
	import {
		FillExtrusionLayer,
		MapLibre,
		Marker,
		RasterLayer,
		RasterTileSource
	} from 'svelte-maplibre';
	import { PUBLIC_MAPTILER_KEY } from '$app/env/public';
	import BuildingMarkers from './BuildingMarkers.svelte';
	import OrgMarkers from './OrgMarkers.svelte';
	import PlaceMarkers from './PlaceMarkers.svelte';
	import DormMarkers from './DormMarkers.svelte';
	import TransitLayer from './TransitLayer.svelte';
	import TrailLine from './TrailLine.svelte';
	import DirectionsLine from './directions/DirectionsLine.svelte';
	import MapEntityPin from '#lib/components/map/MapEntityPin.svelte';
	import PinGlyph, { type PinGlyphName } from '#lib/components/map/PinGlyph.svelte';
	import TripPin from '#lib/components/map/TripPin.svelte';
	import { parseSpot } from '#lib/utils/map/dropped-pin.js';
	import MapContextMenu from './MapContextMenu.svelte';
	import MeasureLayer from './MeasureLayer.svelte';
	import WalkingLayer from './WalkingLayer.svelte';
	import type { MapMouseEvent } from 'maplibre-gl';
	import * as maplibre from 'maplibre-gl';
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
	import {
		getContributeStore,
		getLayersStore,
		getMapEditStore,
		getMapStore,
		getMapToolsStore,
		getMapTypeStore,
		getMeasureRouteStore,
		getSearchInfo,
		getSheetStore,
		getThemeStore,
		getTravelTimeStore
	} from '#lib/utils/context.js';
	import { mapView } from '#lib/utils/map/map-filters.js';
	import { syncBasemapPalette } from '#lib/utils/map/map-basemap-palette.js';
	import { getCampusSpots } from '#lib/functions/campus.remote.js';
	import { nameOfPoint } from '#lib/utils/nearby.js';
	import { groupSpot, layoutPins, pinTone } from '#lib/utils/map/pin-layout.js';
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
	const layers = getLayersStore();
	const mapToolsStore = getMapToolsStore();
	const travelTime = getTravelTimeStore();
	const contribute = getContributeStore();

	// The place a suggestion is about comes into the map its panel leaves open.
	$effect(() => {
		const at = contribute.fromHub && mapToolsStore.page === 'suggest' && contribute.target?.at;
		if (at && mapToolsStore.open) map.fitBeside([at, at]);
	});
	const measure = getMeasureRouteStore();
	let container = $state<HTMLDivElement | null>(null);
	const droppedPin = $derived(
		page.route.id === '/(app)/map/pin' ? parseSpot(page.url.searchParams.get('at')) : null
	);
	/** One place, or a trip, is the point: the rest step back to dots. */
	const othersAsDots = $derived.by(() => {
		const view = mapView(page.route.id);
		if (layers.myClasses || mapToolsStore.groupOpen) return true;
		if (page.route.id?.includes('/map/transit')) return true;
		if (view === 'trip') return page.url.searchParams.has('to');
		return view === 'place' && searchInfo.hasActiveResult();
	});
	let tilted = $state(false);
	const extrusion = $derived(theme.resolved === 'dark' ? '#3a3330' : '#e6dfda');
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
		const syncTilt = () => (tilted = !isMap2DPitch(instance.getPitch()));
		instance.on('pitch', syncTilt);
		return () => {
			instance.off('pitch', syncTilt);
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

	const PIN_KINDS: Record<
		string,
		{ kind: string; icon: string; glyph: PinGlyphName; color?: string }
	> = {
		building: { kind: 'Class building', icon: 'building', glyph: 'school' },
		dorm: { kind: 'Dorm', icon: 'dorm', glyph: 'dorm', color: 'var(--theme-pin-dorm)' },
		private: { kind: 'Private dorm', icon: 'dorm', glyph: 'dorm', color: 'var(--theme-pin-dorm)' },
		landmark: {
			kind: 'Landmark',
			icon: 'landmark',
			glyph: 'landmark',
			color: 'var(--theme-pin-place)'
		},
		establishment: {
			kind: 'Food or store',
			icon: 'store',
			glyph: 'establishment',
			color: 'var(--theme-pin-place)'
		},
		office: { kind: 'Office', icon: 'office', glyph: 'office', color: 'var(--theme-pin-place)' },
		organization: {
			kind: 'Student org',
			icon: 'organization',
			glyph: 'organization',
			color: 'var(--theme-pin-place)'
		}
	};

	/** Places that share a spot: only a list can tell them apart. */
	function listGroup(
		pins: HTMLElement[],
		[x, y]: [number, number],
		at: { lat: number; lng: number }
	) {
		mapToolsStore.group = {
			places: pins.map((pin, id) => ({
				id,
				label: pin.querySelector('.pin-label')?.firstChild?.textContent?.trim() ?? '',
				kind: PIN_KINDS[pinTone(pin)].kind,
				icon: PIN_KINDS[pinTone(pin)].icon,
				open: () => {
					pinGroups.delete(pin);
					pin.click();
				}
			})),
			tone: pinTone(pins[0]),
			at,
			screen: { x, y }
		};
		listed = pins;
		mapToolsStore.show('group');
	}

	// The listed group has a pin of its own.
	let listed = $state.raw<HTMLElement[]>([]);
	$effect(() => {
		if (!mapToolsStore.groupOpen) return;
		const pins = listed;
		for (const pin of pins) pin.style.visibility = 'hidden';
		return () => {
			for (const pin of pins) pin.style.visibility = '';
		};
	});

	/** The next tap starts a walk, adds a point, or places a pin. */
	async function onMapTap(event: MapMouseEvent) {
		const { lat, lng } = event.lngLat;
		const naming = () =>
			getCampusSpots().then((spots) => nameOfPoint(spots, { lat, lon: lng }, 40));
		if (travelTime.active && travelTime.choosing) {
			travelTime.setOrigin(lat, lng, (await naming()) ?? 'Dropped pin');
		} else if (measure.active) {
			// A tap on a numbered point opens it instead.
			if (event.originalEvent.target !== map.getRawInstance()?.getCanvas()) return;
			measure.addWaypoint(lat, lng, await naming());
		} else {
			map.pickPin(event.lngLat);
		}
	}

	const aiming = $derived((travelTime.active && travelTime.choosing) || measure.active);
	$effect(() => {
		const canvas = map.getRawInstance()?.getCanvas();
		if (!canvas || !aiming) return;
		canvas.style.cursor = 'crosshair';
		return () => {
			canvas.style.cursor = '';
		};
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
		event.preventDefault();
		event.stopPropagation();
		if (zoom === null) {
			listGroup(pins, center, instance.unproject(center));
			return;
		}
		instance.easeTo({ center: instance.unproject(center), zoom, duration: 600 });
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={container}
	class="map-container absolute inset-0 z-0"
	class:others-as-dots={othersAsDots}
	class:tool-open={travelTime.active || measure.active}
	onclickcapture={onPress}
	onkeydowncapture={onPress}
>
	<MapLibre
		bind:map={() => map.getRawInstance(), (instance) => map.setRawInstance(instance)}
		{...map.options}
		onload={(instance) => map.setZoomLevel(instance.getZoom())}
		onzoom={(event) => map.setZoomLevel(event.target.getZoom())}
		onclick={onMapTap}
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
		{#if tilted}
			<!-- The basemap's own buildings, standing up. -->
			<FillExtrusionLayer
				id={BUILDING_3D_LAYER_ID}
				source="openmaptiles"
				sourceLayer="building"
				minzoom={14}
				paint={{
					'fill-extrusion-color': extrusion,
					'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6],
					'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
					'fill-extrusion-opacity': 0.9,
					'fill-extrusion-vertical-gradient': false
				}}
			/>
		{/if}
		<UserLocationMarker />
		{#if droppedPin}
			<Marker lngLat={[droppedPin.lon, droppedPin.lat]} anchor="bottom">
				<TripPin last spot label="Dropped pin" />
			</Marker>
		{/if}
		{#if mapToolsStore.open && mapToolsStore.page === 'suggest' && contribute.fromHub && contribute.target?.at}
			{@const { at, entityType, name } = contribute.target}
			<Marker lngLat={[at.lng, at.lat]} anchor="bottom">
				<TripPin
					last
					label={name}
					glyph={entityType === 'dorm'
						? 'dorm'
						: entityType === 'place'
							? 'establishment'
							: 'school'}
				/>
			</Marker>
		{/if}
		<WalkingLayer />
		<MeasureLayer />
		{#if mapToolsStore.groupOpen && mapToolsStore.group}
			{@const { at, places, tone } = mapToolsStore.group}
			<Marker lngLat={[at.lng, at.lat]} anchor="bottom">
				<div style:--pin={PIN_KINDS[tone].color}>
					<TripPin
						last
						label={`${places.length} places close together`}
						glyph={PIN_KINDS[tone].glyph}
						count={places.length}
					/>
				</div>
			</Marker>
		{/if}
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
		<svelte:boundary>
			{#snippet pending()}{/snippet}
			{#snippet failed()}{/snippet}
			<TransitLayer />
		</svelte:boundary>
		<TrailLine />
		<DirectionsLine />
		<BuildingMarkers />
		<DormMarkers />
		<OrgMarkers />
		<PlaceMarkers />
	</MapLibre>
	<MapContextMenu />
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

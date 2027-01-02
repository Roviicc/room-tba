<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import MapEntityPin from '#lib/components/map/MapEntityPin.svelte';
	import PinGlyph from '#lib/components/map/PinGlyph.svelte';
	import { isPlaceLandmark, placeKind } from '#lib/constants/content/categories/place.js';
	import { getMapPlacesData } from '#lib/functions/places.remote.js';
	import { getMapStore, getSavedPlacesStore, getSearchInfo } from '#lib/utils/context.js';
	import { pinFilter } from '#lib/utils/map/map-filters.js';
	import { hasLocation } from '#lib/utils/map/marker.js';
	import { LABEL_MIN_ZOOM, POI_LABEL_MIN_ZOOM, POI_MIN_ZOOM } from '#lib/utils/map/pin-layout.js';

	const map = getMapStore();
	const searchInfo = getSearchInfo();
	const savedPlaces = getSavedPlacesStore();
	const filter = $derived(pinFilter());
	const placesQuery = getMapPlacesData();
	await placesQuery;
	const places = $derived(placesQuery.current ?? []);

	const shown = $derived(places.filter((place) => !filter || filter === placeKind(place.category)));

	function handleMarkerClick(place: (typeof shown)[number]) {
		return async () => {
			await goto(resolve(`map/places/${place.id}`));
			if (place.lon && place.lat) {
				map.centerMarker([place.lon, place.lat]);
			}
		};
	}
</script>

{#each shown as place (`place:${place.id}`)}
	{#if hasLocation(place) && (filter || map.withinZoom(POI_MIN_ZOOM) || searchInfo.isActiveMarker(place.name, 'place'))}
		<!-- /* poiPinsVisible || sponsoredPlacePins.has(place.name) || */ /* searchInfo.category === 'place' && searchInfo.inputValue === place.name */ -->
		{#if place.lon && place.lat}
			<!-- {@const centralHoverPreview = shouldShowEntityHoverPreview()}
			{@const previewSuppressed =
				centralHoverPreview && isPlaceHoverPreview(entityHoverPreviewStore.entity, place.id)}
			{@const pinSponsorId = sponsoredPlacePins.get(place.name)} -->
			<MapEntityPin
				label={place.name}
				tone={isPlaceLandmark(place.category) ? 'landmark' : 'establishment'}
				active={searchInfo.isActiveMarker(place.name, 'place')}
				labelVisible={map.withinZoom(filter ? LABEL_MIN_ZOOM : POI_LABEL_MIN_ZOOM)}
				starred={savedPlaces.isSaved(`/map/places/${place.id}`)}
				lngLat={[place.lon, place.lat]}
				target={{ entityType: 'place', id: place.id, name: place.name, version: place.version }}
				onclick={handleMarkerClick(place)}
			>
				{#if isPlaceLandmark(place.category)}
					<PinGlyph name="landmark" size={17} />
				{:else}
					<PinGlyph name="establishment" size={17} />
				{/if}
			</MapEntityPin>
		{/if}
	{/if}
{/each}

<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import MapEntityPin from '#lib/components/map/MapEntityPin.svelte';
	import PinGlyph from '#lib/components/map/PinGlyph.svelte';
	import { getMapDormsData } from '#lib/functions/dorms.remote.js';
	import { getMapStore, getSavedPlacesStore, getSearchInfo } from '#lib/utils/context.js';
	import { pinFilter } from '#lib/utils/map/map-filters.js';
	import { hasLocation } from '#lib/utils/map/marker.js';
	import { LABEL_MIN_ZOOM } from '#lib/utils/map/pin-layout.js';

	const map = await getMapStore();
	const searchInfo = getSearchInfo();
	const savedPlaces = getSavedPlacesStore();
	const filter = $derived(pinFilter());
	const dorms = await getMapDormsData();

	function handleMarkerClick(dorm: (typeof dorms)[number]) {
		return async () => {
			await goto(resolve(`map/dorms/${dorm.id}`));
			if (dorm.lon && dorm.lat) map.centerMarker([dorm.lon, dorm.lat]);
		};
	}
</script>

{#each dorms as dorm (`dorm:${dorm.id}`)}
	{#if hasLocation(dorm) && (!filter || filter === 'dorm')}
		{#if dorm.lat && dorm.lon}
			<MapEntityPin
				label={dorm.name}
				target={{ entityType: 'dorm', id: dorm.id, name: dorm.name, version: dorm.version }}
				tone={dorm.isUpManaged ? 'dorm' : 'privateDorm'}
				active={searchInfo.isActiveMarker(dorm.name, 'dorm')}
				lngLat={[dorm.lon, dorm.lat]}
				onclick={handleMarkerClick(dorm)}
				labelVisible={map.withinZoom(LABEL_MIN_ZOOM)}
				starred={savedPlaces.isSaved(`/map/dorms/${dorm.id}`)}
			>
				<PinGlyph name="dorm" size={17} />
			</MapEntityPin>
		{/if}
	{/if}
{/each}

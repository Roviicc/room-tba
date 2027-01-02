<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import MapEntityPin from '#lib/components/map/MapEntityPin.svelte';
	import PinGlyph from '#lib/components/map/PinGlyph.svelte';
	import { isClassBuilding } from '#lib/constants/content/categories/building.js';
	import { getBuildingIdsWithClasses } from '#lib/functions/classes.remote.js';
	import { getMapBuildingsData } from '#lib/functions/buildings.remote.js';
	import {
		getLayersStore,
		getMapStore,
		getPlannerStore,
		getSavedPlacesStore,
		getSearchInfo,
		getTermStore
	} from '#lib/utils/context.js';
	import { buildingsOfClasses } from '#lib/utils/planner/class-route.js';
	import { pinFilter } from '#lib/utils/map/map-filters.js';
	import { hasLocation } from '#lib/utils/map/marker.js';
	import { LABEL_MIN_ZOOM } from '#lib/utils/map/pin-layout.js';

	const map = getMapStore();
	const searchInfo = getSearchInfo();
	const savedPlaces = getSavedPlacesStore();
	const filter = $derived(pinFilter());
	const termStore = getTermStore();
	const plannerStore = getPlannerStore();
	const layers = getLayersStore();
	const buildings = await getMapBuildingsData();
	const classVenueIds = $derived(
		new Set(
			termStore.activeTermId === null ? [] : await getBuildingIdsWithClasses(termStore.activeTermId)
		)
	);

	/** Buildings of the plan's classes, while that layer is on. */
	const classBuildings = $derived(
		layers.myClasses ? await buildingsOfClasses(plannerStore.activePlan?.sections ?? []) : new Set()
	);
	function handleMarkerClick(building: (typeof buildings)[number]) {
		return async () => {
			await goto(resolve(`map/buildings/${building.id}`));
			map.centerMarker([building.lon, building.lat]);
		};
	}
</script>

{#each buildings as building (building.id)}
	{#if hasLocation(building) && (!filter || filter === 'building')}
		<MapEntityPin
			label={building.buildingName}
			target={{
				entityType: 'building',
				id: building.id,
				name: building.buildingName,
				version: building.version
			}}
			active={searchInfo.isActiveMarker(building.buildingName, 'building')}
			onclick={handleMarkerClick(building)}
			lngLat={[building.lon, building.lat]}
			labelVisible={map.withinZoom(LABEL_MIN_ZOOM)}
			myClass={classBuildings.has(building.id)}
			starred={savedPlaces.isSaved(`/map/buildings/${building.id}`)}
		>
			<PinGlyph name={isClassBuilding(building, classVenueIds) ? 'school' : 'building'} size={17} />
		</MapEntityPin>
	{/if}
{/each}

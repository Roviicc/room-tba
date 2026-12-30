<script lang="ts">
	import { isClassBuilding } from '#lib/constants/content/categories/building.js';
	import { getBuildingIdsWithClasses } from '#lib/functions/classes.remote.js';
	import { getMapBuildingsData } from '#lib/functions/buildings.remote.js';
	import { getTermStore } from '#lib/utils/context.js';
	import { hasLocation } from '#lib/utils/map/marker.js';
	import type { CampusPin } from '#lib/utils/map/pin-clusters.js';

	const { onPins }: { onPins: (pins: CampusPin[]) => void } = $props();
	const termStore = getTermStore();
	const buildings = getMapBuildingsData();
	await buildings;
	const classVenues = $derived(
		new Set(
			termStore.activeTermId === null ? [] : await getBuildingIdsWithClasses(termStore.activeTermId)
		)
	);
	$effect(() => {
		const pins: CampusPin[] = [];
		for (const building of buildings.current ?? []) {
			if (!hasLocation(building)) continue;
			const { id, version, buildingName: name, lon, lat } = building;
			pins.push({
				target: { entityType: 'building', id, name, version },
				lngLat: [lon, lat],
				icon: isClassBuilding(building, classVenues) ? 'school' : 'building',
				tone: 'building'
			});
		}
		onPins(pins);
	});
</script>

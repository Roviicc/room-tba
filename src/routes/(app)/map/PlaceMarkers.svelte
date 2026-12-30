<script lang="ts">
	import { isPlaceLandmark } from '#lib/constants/content/categories/place.js';
	import { getMapPlacesData } from '#lib/functions/places.remote.js';
	import { hasLocation } from '#lib/utils/map/marker.js';
	import type { CampusPin } from '#lib/utils/map/pin-clusters.js';

	const { onPins }: { onPins: (pins: CampusPin[]) => void } = $props();
	const places = getMapPlacesData();
	await places;
	$effect(() => {
		const pins: CampusPin[] = [];
		for (const place of places.current ?? []) {
			if (!hasLocation(place)) continue;
			const { id, version, name, lon, lat } = place;
			const icon = isPlaceLandmark(place.category) ? 'landmark' : 'establishment';
			pins.push({
				target: { entityType: 'place', id, name, version },
				lngLat: [lon, lat],
				icon,
				tone: icon
			});
		}
		onPins(pins);
	});
</script>

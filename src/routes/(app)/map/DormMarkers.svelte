<script lang="ts">
	import { getMapDormsData } from '#lib/functions/dorms.remote.js';
	import { hasLocation } from '#lib/utils/map/marker.js';
	import type { CampusPin } from '#lib/utils/map/pin-clusters.js';

	const { onPins }: { onPins: (pins: CampusPin[]) => void } = $props();
	const dorms = getMapDormsData();
	await dorms;
	$effect(() => {
		const pins: CampusPin[] = [];
		for (const dorm of dorms.current ?? []) {
			if (!hasLocation(dorm)) continue;
			const { id, version, name, lon, lat } = dorm;
			pins.push({
				target: { entityType: 'dorm', id, name, version },
				lngLat: [lon, lat],
				icon: 'dorm',
				tone: dorm.isUpManaged ? 'dorm' : 'privateDorm'
			});
		}
		onPins(pins);
	});
</script>

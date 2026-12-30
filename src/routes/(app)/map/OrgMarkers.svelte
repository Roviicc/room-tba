<script lang="ts">
	import { isStudentOrganization } from '#lib/constants/content/categories/org.js';
	import { getMapOrgsData } from '#lib/functions/organizations.remote.js';
	import { hasLocation } from '#lib/utils/map/marker.js';
	import type { CampusPin } from '#lib/utils/map/pin-clusters.js';

	const { onPins }: { onPins: (pins: CampusPin[]) => void } = $props();
	const organizations = getMapOrgsData();
	await organizations;
	$effect(() => {
		const pins: CampusPin[] = [];
		for (const org of organizations.current ?? []) {
			if (!hasLocation(org)) continue;
			const { id, version, name, lon, lat } = org;
			const icon = isStudentOrganization(org.category) ? 'organization' : 'office';
			pins.push({
				target: { entityType: 'organization', id, name, version },
				lngLat: [lon, lat],
				icon,
				tone: icon
			});
		}
		onPins(pins);
	});
</script>

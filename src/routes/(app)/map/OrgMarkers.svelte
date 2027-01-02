<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import MapEntityPin from '#lib/components/map/MapEntityPin.svelte';
	import PinGlyph from '#lib/components/map/PinGlyph.svelte';
	import { isStudentOrganization } from '#lib/constants/content/categories/org.js';
	import { getMapOrgsData } from '#lib/functions/organizations.remote.js';
	import { getMapStore, getSavedPlacesStore, getSearchInfo } from '#lib/utils/context.js';
	import { pinFilter } from '#lib/utils/map/map-filters.js';
	import { hasLocation } from '#lib/utils/map/marker.js';
	import {
		LABEL_MIN_ZOOM,
		ORG_PINS_PHONE_MIN_ZOOM,
		POI_LABEL_MIN_ZOOM,
		POI_MIN_ZOOM
	} from '#lib/utils/map/pin-layout.js';

	const map = getMapStore();
	const searchInfo = getSearchInfo();
	const savedPlaces = getSavedPlacesStore();
	const filter = $derived(pinFilter());
	const organizations = await getMapOrgsData();
	const phone = new MediaQuery('max-width: 47.99rem');
	const minZoom = $derived(phone.current ? ORG_PINS_PHONE_MIN_ZOOM : POI_MIN_ZOOM);
	const orgKind = (org: (typeof organizations)[number]) =>
		isStudentOrganization(org.category) ? 'organization' : 'office';

	function handleMarkerClick(org: (typeof organizations)[number]) {
		return async () => {
			await goto(resolve(`map/organizations/${org.id}`));
			if (org.lon && org.lat) map.centerMarker([org.lon, org.lat]);
		};
	}
</script>

{#each organizations as org (`org:${org.id}`)}
	{#if hasLocation(org) && ((filter ? filter === orgKind(org) : map.withinZoom(minZoom)) || searchInfo.isActiveMarker(org.name, 'organization'))}
		<MapEntityPin
			label={org.name}
			lngLat={[org.lon, org.lat]}
			target={{ entityType: 'organization', id: org.id, name: org.name, version: org.version }}
			onclick={handleMarkerClick(org)}
			tone={orgKind(org)}
			active={searchInfo.isActiveMarker(org.name, 'organization')}
			labelVisible={map.withinZoom(filter ? LABEL_MIN_ZOOM : POI_LABEL_MIN_ZOOM)}
			starred={savedPlaces.isSaved(`/map/organizations/${org.id}`)}
		>
			<PinGlyph name={orgKind(org)} size={17} />
		</MapEntityPin>
	{/if}
{/each}

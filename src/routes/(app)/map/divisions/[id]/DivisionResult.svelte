<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import PlaceFooter from '#lib/components/place/PlaceFooter.svelte';
	import PlaceHeader from '#lib/components/place/PlaceHeader.svelte';
	import RoomsByBuilding from '#lib/components/place/RoomsByBuilding.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import type { getDivisionById } from '#lib/functions/divisions.remote.js';
	import { getCollegeById } from '#lib/functions/colleges.remote.js';
	import { getRoomsOf } from '#lib/functions/rooms.remote.js';
	import { getMapStore } from '#lib/utils/context.js';
	import { pointsBounds } from '#lib/utils/map/map-fit.js';

	const { division }: { division: Awaited<ReturnType<typeof getDivisionById>> } = $props();

	const map = getMapStore();
	const rooms = $derived(await getRoomsOf({ parent: 'division', id: division.id }));
	const college = $derived(
		division.collegeId ? await getCollegeById(String(division.collegeId)) : null
	);
	const bounds = $derived(
		pointsBounds(
			rooms.flatMap(({ lat, lon }): [number, number][] =>
				lat != null && lon != null ? [[lon, lat]] : []
			)
		)
	);
	const buildings = $derived(new Set(rooms.map((room) => room.buildingId ?? 0)).size);
	const facts = $derived(
		rooms.length === 0
			? null
			: `${rooms.length} ${rooms.length === 1 ? 'room' : 'rooms'} in ${buildings} ${buildings === 1 ? 'building' : 'buildings'}`
	);
</script>

<PlaceHeader
	title={division.divisionName}
	{facts}
	parent={college && { label: college.collegeName, href: `/map/colleges/${college.id}` }}
>
	{#snippet main()}
		{#if bounds}
			<Button onclick={() => bounds && map.fitBounds(bounds)}>
				{#snippet icon()}<DesignIcon name="map-line" />{/snippet}
				Show on map
			</Button>
		{/if}
		{#if division.websiteLink}
			<Button kind="secondary" href={division.websiteLink} target="_blank">
				{#snippet icon()}<DesignIcon name="external" />{/snippet}
				Website
			</Button>
		{/if}
	{/snippet}
</PlaceHeader>
<RoomsByBuilding {rooms} empty="No rooms listed for this institute yet." />
<PlaceFooter
	type="division"
	name={division.divisionName}
	edit={{ id: division.id, version: division.version, divisionName: division.divisionName }}
	updatedAt={division.updatedAt}
/>

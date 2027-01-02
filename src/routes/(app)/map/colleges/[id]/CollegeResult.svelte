<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import PlaceFooter from '#lib/components/place/PlaceFooter.svelte';
	import PlaceHeader from '#lib/components/place/PlaceHeader.svelte';
	import RoomsByBuilding from '#lib/components/place/RoomsByBuilding.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import type { getCollegeById } from '#lib/functions/colleges.remote.js';
	import { getDivisionsByCollegeId } from '#lib/functions/divisions.remote.js';
	import { getRoomsOf } from '#lib/functions/rooms.remote.js';
	import { getMapStore } from '#lib/utils/context.js';
	import { collegeLabel } from '#lib/utils/directory-labels.js';
	import { pointsBounds } from '#lib/utils/map/map-fit.js';

	const { college }: { college: Awaited<ReturnType<typeof getCollegeById>> } = $props();

	const map = getMapStore();
	const rooms = $derived(await getRoomsOf({ parent: 'college', id: college.id }));
	const divisions = $derived(await getDivisionsByCollegeId(String(college.id)));
	const label = $derived(collegeLabel(college.collegeName, college.websiteLink));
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

<PlaceHeader title={label.name} facts={[label.acronym, facts].filter(Boolean).join(', ') || null}>
	{#snippet main()}
		{#if bounds}
			<Button onclick={() => bounds && map.fitBounds(bounds)}>
				{#snippet icon()}<DesignIcon name="map-line" />{/snippet}
				Show on map
			</Button>
		{/if}
		{#if college.websiteLink}
			<Button kind="secondary" href={college.websiteLink} target="_blank">
				{#snippet icon()}<DesignIcon name="external" />{/snippet}
				Website
			</Button>
		{/if}
	{/snippet}
</PlaceHeader>
<section aria-label="Institutes and departments" data-sheet-peek-end>
	<h3>Institutes and departments</h3>
	{#if divisions.length > 0}
		<ul>
			{#each divisions as item (item.id)}
				<Row title={item.divisionName} href={`/map/divisions/${item.id}`} />
			{/each}
		</ul>
	{:else}
		<p>None listed yet.</p>
	{/if}
</section>
<RoomsByBuilding {rooms} empty="No rooms listed for this college yet." />
<PlaceFooter
	type="college"
	name={college.collegeName}
	edit={{ id: college.id, version: college.version, collegeName: college.collegeName }}
	updatedAt={college.updatedAt}
/>

<style>
	h3 {
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.3;
	}

	p {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
	}
</style>

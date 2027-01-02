<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import EntityStreetAddress from '#lib/components/entity/EntityStreetAddress.svelte';
	import Nearby from '#lib/components/place/Nearby.svelte';
	import PlaceFooter from '#lib/components/place/PlaceFooter.svelte';
	import PlaceHeader from '#lib/components/place/PlaceHeader.svelte';
	import PlacePhotos from '#lib/components/place/PlacePhotos.svelte';
	import { suggester } from '#lib/utils/suggest.js';
	import Button from '#lib/components/ui/Button.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import { placeCategoryLabel } from '#lib/constants/content/categories/place.js';
	import type { getPlaceById } from '#lib/functions/places.remote.js';
	import { trailStopForPlace } from '#lib/utils/makiling-trail.js';
	import { expandCampusAbbreviations } from '#lib/utils/place-facts.js';

	const { place }: { place: Awaited<ReturnType<typeof getPlaceById>> } = $props();

	const suggest = suggester();
	/** Hours too long for the line under the name get a row. */
	const longHours = $derived((place.hours?.length ?? 0) > 60);
	const trailStop = $derived(trailStopForPlace(place.name));
	const edit = $derived({
		id: place.id,
		version: place.version,
		name: place.name,
		description: place.description ?? ''
	});
</script>

<PlaceHeader
	title={place.name}
	label={placeCategoryLabel(place.category)}
	facts={longHours ? null : place.hours}
	at={place}
	to={`place:${place.id}`}
>
	{#snippet pills()}
		{#if trailStop}
			<a href={`/map/trail?trail=${trailStop.id}`}
				><DesignIcon name="route" size={18} />Show trail</a
			>
		{/if}
	{/snippet}
</PlaceHeader>

<div data-sheet-peek-end>
	<PlacePhotos
		kind="place"
		name={place.name}
		imageUrl={place.imageUrl}
		lat={place.lat}
		lon={place.lon}
		showEmpty
	/>
</div>
{#if place.lat != null && place.lon != null}
	<EntityStreetAddress lat={place.lat} lon={place.lon} />
{/if}
{#if place.description}<p>{expandCampusAbbreviations(place.description)}</p>{/if}
<ul>
	{#if !place.hours && ['food', 'service'].includes(place.category ?? '')}
		<Row title="Opening hours" detail="Not listed yet">
			{#snippet icon()}<DesignIcon name="clock" size={22} />{/snippet}
			{#snippet trailing()}
				<Button
					kind="soft"
					size="small"
					aria-label="Add opening hours"
					onclick={() =>
						suggest({
							kind: 'hours',
							entityType: 'place',
							id: place.id,
							version: place.version,
							name: place.name
						})}
				>
					Add
				</Button>
			{/snippet}
		</Row>
	{:else if longHours && place.hours}
		<Row title={place.hours} detail="Hours">
			{#snippet icon()}<DesignIcon name="clock" size={22} />{/snippet}
		</Row>
	{/if}
	{#each [{ title: 'Website', href: place.websiteLink }, { title: 'Facebook', href: place.facebookLink }].filter((link) => link.href) as link (link.title)}
		<Row title={link.title}>
			{#snippet icon()}<DesignIcon name="external" size={22} />{/snippet}
			{#snippet trailing()}
				<Button
					kind="soft"
					size="small"
					href={link.href ?? ''}
					target="_blank"
					aria-label={`Open ${place.name} ${link.title}`}
				>
					Open
				</Button>
			{/snippet}
		</Row>
	{/each}
</ul>
{#if place.lat != null && place.lon != null}
	<Nearby at={{ lat: place.lat, lon: place.lon }} self={`/map/places/${place.id}`} />
{/if}
<PlaceFooter type="place" name={place.name} {edit} updatedAt={place.updatedAt} at={place} />

<style>
	p {
		line-height: 1.5;
	}
</style>

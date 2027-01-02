<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import PlaceFooter from '#lib/components/place/PlaceFooter.svelte';
	import PlaceHeader from '#lib/components/place/PlaceHeader.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import type { getEventById } from '#lib/functions/events.remote.js';
	import { formatCampusRange } from '#lib/utils/event/event-time.js';

	const { event }: { event: Awaited<ReturnType<typeof getEventById>> } = $props();

	const STATUS: Record<string, string> = {
		active: 'Happening now',
		upcoming: 'Upcoming',
		past: 'Past event'
	};
	const location = $derived(event.locations.find((l) => l.isPrimary) ?? event.locations[0] ?? null);
</script>

<PlaceHeader
	title={event.title}
	label={STATUS[event.status]}
	facts={location?.resolvedLabel}
	at={location && { lat: location.resolvedLat, lon: location.resolvedLon }}
	pinName={location?.resolvedLabel}
/>
<ul data-sheet-peek-end>
	<Row
		title={formatCampusRange(event.occurrenceStartsAt, event.occurrenceEndsAt)}
		detail="Manila time"
	>
		{#snippet icon()}<DesignIcon name="clock" size={22} />{/snippet}
	</Row>
	{#each event.locations as place (place.id)}
		<Row title={place.resolvedLabel} detail={place.isPrimary ? 'Where it is' : 'Also here'}>
			{#snippet icon()}<DesignIcon name="pin" size={22} />{/snippet}
		</Row>
	{/each}
	{#if event.sourceUrl}
		<Row title="Event page">
			{#snippet icon()}<DesignIcon name="external" size={22} />{/snippet}
			{#snippet trailing()}
				<Button
					kind="soft"
					size="small"
					href={event.sourceUrl ?? ''}
					target="_blank"
					aria-label={`Open the ${event.title} page`}
				>
					Open
				</Button>
			{/snippet}
		</Row>
	{/if}
</ul>
{#if event.description}<p>{event.description}</p>{/if}
{#each event.routes as route (route.id)}
	<section>
		<h3>{route.name}</h3>
		{#if route.description}<p>{route.description}</p>{/if}
		<ol>
			{#each route.stops as stop (stop.id)}<li>{stop.resolvedLabel}</li>{/each}
		</ol>
	</section>
{/each}
<PlaceFooter
	type="event"
	name={event.title}
	edit={{
		id: event.id,
		version: event.version,
		title: event.title,
		description: event.description ?? ''
	}}
	updatedAt={event.updatedAt}
/>

<style>
	h3 {
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.3;
	}

	p,
	ol {
		line-height: 1.5;
	}

	ol {
		padding-left: 1.25rem;
		list-style: decimal;
	}
</style>

<script lang="ts">
	import Button from '#lib/components/ui/Button.svelte';
	import Chip from '#lib/components/ui/Chip.svelte';
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';
	import { getEvents } from '#lib/functions/events.remote.js';
	import { formatCampusRange } from '#lib/utils/event/event-time.js';

	/** Past events start folded to this many; the rest are a tap away. */
	const PAST_PREVIEW = 5;
	const campusDate = (options: Intl.DateTimeFormatOptions) =>
		new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', ...options });
	const MONTH = campusDate({ month: 'short' });
	const DAY = campusDate({ day: 'numeric' });

	const events = $derived(await getEvents());
	const upcomingEvents = $derived(
		events
			.filter((event) => event.status !== 'past')
			.sort((a, b) => a.occurrenceStartsAt.localeCompare(b.occurrenceStartsAt))
	);
	const pastEvents = $derived(
		events
			.filter((event) => event.status === 'past')
			.sort((a, b) => b.occurrenceStartsAt.localeCompare(a.occurrenceStartsAt))
	);

	let past = $state(false);
	let showAllPast = $state(false);
	const shown = $derived(
		!past ? upcomingEvents : showAllPast ? pastEvents : pastEvents.slice(0, PAST_PREVIEW)
	);
</script>

<PanelHeader title="Campus events" detail="Times are in Manila time" onclose="/map" />
<div class="tabs" role="group" aria-label="Which events">
	<Chip active={!past} onclick={() => (past = false)}>Upcoming</Chip>
	{#if pastEvents.length > 0}
		<Chip active={past} onclick={() => (past = true)}>Past</Chip>
	{/if}
</div>
{#if shown.length > 0}
	<ul>
		{#each shown as event (event.id)}
			{@const start = new Date(event.occurrenceStartsAt)}
			{@const place = event.locations.find((location) => location.isPrimary) ?? event.locations[0]}
			<li>
				<a href={`/map/events/${event.id}`}>
					<span class="date">
						<small>{MONTH.format(start)}</small>{DAY.format(start)}
					</span>
					<span>
						<strong>{event.title}</strong>
						<span class="meta">
							{event.status === 'active' ? 'Happening now, ' : ''}{[
								formatCampusRange(event.occurrenceStartsAt, event.occurrenceEndsAt),
								place?.resolvedLabel
							]
								.filter(Boolean)
								.join(', ')}
						</span>
					</span>
				</a>
			</li>
		{/each}
	</ul>
	{#if past && pastEvents.length > PAST_PREVIEW}
		<Button
			kind="secondary"
			aria-expanded={showAllPast}
			onclick={() => (showAllPast = !showAllPast)}
		>
			{showAllPast ? 'Show fewer' : `Show all ${pastEvents.length} past events`}
		</Button>
	{/if}
{:else}
	<p>No upcoming campus events right now. Check back soon.</p>
{/if}

<style>
	.tabs {
		display: flex;
		gap: 0.5rem;
	}

	p,
	.meta {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	li:not(:last-child) {
		border-bottom: 1px solid var(--theme-line);
	}

	li a {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		width: 100%;
		padding-block: 0.625rem;
		text-align: left;
		cursor: pointer;
	}

	li a:hover strong {
		color: var(--theme-accent-text);
	}

	li a:focus-visible {
		outline: 3px solid var(--theme-focus);
		outline-offset: -3px;
	}

	.date {
		display: grid;
		flex: none;
		place-content: center;
		width: 3rem;
		height: 3.25rem;
		border-radius: 0.5rem;
		background: var(--theme-accent-soft);
		color: var(--theme-accent-text);
		font-size: 1.25rem;
		font-weight: 700;
		line-height: 1.2;
		text-align: center;
	}

	.date small {
		font-size: 0.75rem;
		font-weight: 600;
	}

	strong {
		display: block;
		font-weight: 600;
		line-height: 1.3;
	}
</style>

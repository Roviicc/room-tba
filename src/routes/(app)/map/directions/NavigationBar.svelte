<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Notice from '#lib/components/ui/Notice.svelte';
	import type { getRoomById } from '#lib/functions/rooms.remote.js';
	import { formatDistance, formatDuration } from '#lib/utils/campus/campus-route.js';
	import {
		getDirectionsStore,
		getPlannerStore,
		getTermStore,
		getUserLocation
	} from '#lib/utils/context.js';
	import { expandCampusAbbreviations } from '#lib/utils/place-facts.js';
	import { findNextClass, formatClock } from '#lib/utils/planner/today-agenda.js';
	import { suggester } from '#lib/utils/suggest.js';
	import type { Navigation } from './navigation.svelte.js';
	import { arrivalLabel } from './trip.js';

	/**
	 * The sheet while on the way: what is left, and the one button that moves
	 * the trip on ("I’m here", "I’m on the jeep", "I got off"). The step itself
	 * is the banner on top.
	 */
	type Props = {
		nav: Navigation;
		room: Awaited<ReturnType<typeof getRoomById>> | null;
		onexit: () => void;
		onreroute: () => void;
		/** Set when walking is another way there. */
		onwalk?: () => void;
	};
	let { nav, room, onexit, onreroute, onwalk }: Props = $props();

	const suggest = suggester();
	const directions = getDirectionsStore();
	const userLocation = getUserLocation();
	const plannerStore = getPlannerStore();
	const termStore = getTermStore();

	const step = $derived(nav.step);
	const ride = $derived.by(() => {
		const leg = step && nav.way.legs[step.legIndex];
		return leg?.kind === 'ride' ? leg : null;
	});
	const walkAfter = $derived.by(() => {
		const leg = step && nav.way.legs[step.legIndex + 1];
		return leg?.kind === 'walk' ? leg : null;
	});
	const arrival = $derived(arrivalLabel(nav.remainingSeconds));
	const nextClass = $derived(
		findNextClass(plannerStore.activePlan?.sections ?? [], termStore.activeTerm, new Date())
	);
</script>

{#snippet exit()}
	<Button kind="secondary" aria-label="Exit navigation" onclick={onexit}>
		{#snippet icon()}<DesignIcon name="close" />{/snippet}
		Exit
	</Button>
{/snippet}

<div class="nav" data-sheet-peek-end>
	{#if nav.arrived}
		<div role="status" aria-live="polite">
			{#if !room}
				<h2>You’ve arrived</h2>
			{:else}
				<p class="main">
					{room.directions
						? expandCampusAbbreviations(room.directions)
						: 'We don’t have directions inside this building yet. Check the signs or ask someone nearby.'}
				</p>
			{/if}
			{#if nextClass && nextClass.roomCode === room?.code}
				<p>{nextClass.courseCode} starts at {formatClock(nextClass.startMin)}</p>
			{/if}
		</div>
		<div class="actions">
			<Button href="/map">
				{#snippet icon()}<DesignIcon name="check" />{/snippet}
				Done
			</Button>
			{#if room}
				{#if room.directions}
					<Button kind="secondary" href={`/map/rooms/${room.id}`}>
						{#snippet icon()}<DesignIcon name="edit" />{/snippet}
						Not right?
					</Button>
				{:else}
					<!-- Whoever just found the room knows best how to. -->
					<Button
						kind="secondary"
						onclick={() =>
							suggest({
								kind: 'directions',
								entityType: 'room',
								id: room.id,
								version: room.version,
								name: room.code,
								detail: [room.code, room.buildingName].filter(Boolean).join(', ')
							})}
					>
						{#snippet icon()}<DesignIcon name="edit" />{/snippet}
						Help others find it
					</Button>
				{/if}
			{/if}
		</div>
	{:else if nav.offRoute}
		<Notice
			warn
			icon="info"
			title={`You look about ${formatDistance(nav.offRouteMeters)} off the route.`}
		/>
		<h2>{formatDuration(nav.remainingSeconds)} left</h2>
		<div class="actions">
			<Button onclick={onreroute}>
				{#snippet icon()}<DesignIcon name="route" />{/snippet}
				New route
			</Button>
			<Button kind="secondary" onclick={() => (directions.keepRoute = true)}>Keep this one</Button>
		</div>
		<div class="actions">{@render exit()}</div>
	{:else if step?.kind === 'board' && ride}
		<div role="status" aria-live="polite">
			<h2>Usually about {formatDuration(ride.waitSeconds)}</h2>
			<p>We can’t see where jeeps are right now.</p>
		</div>
		<div class="actions">
			<Button onclick={nav.advance}>
				{#snippet icon()}<DesignIcon name="check" />{/snippet}
				I’m on the jeep
			</Button>
			{#if onwalk}
				<Button kind="secondary" onclick={onwalk}>
					{#snippet icon()}<DesignIcon name="walk" />{/snippet}
					Walk instead
				</Button>
			{/if}
		</div>
		<div class="actions">{@render exit()}</div>
	{:else}
		<div role="status" aria-live="polite">
			<h2>
				{step?.kind === 'alight' ? 'About ' : ''}{formatDuration(nav.remainingSeconds)} left
			</h2>
			<p class="main">
				{step?.kind === 'alight'
					? walkAfter
						? `Then a ${formatDistance(walkAfter.meters)} walk`
						: `Arrives about ${arrival}`
					: `${formatDistance(nav.remainingMeters)}, arrives about ${arrival}`}
			</p>
			{#if !userLocation.coords}
				<p>Waiting for your location. The planned time shows until it comes in.</p>
			{/if}
		</div>
		<div class="actions">
			<Button onclick={nav.advance}>
				{#snippet icon()}<DesignIcon name="check" />{/snippet}
				{step?.kind === 'alight' ? 'I got off' : 'I’m here'}
			</Button>
			{@render exit()}
		</div>
	{/if}
</div>

{#if nav.steps.length > 1 && !nav.arrived}
	<section aria-labelledby="nav-steps">
		<h3 id="nav-steps">All steps</h3>
		<ol aria-label="Steps">
			{#each nav.steps as item, index (index)}
				<li
					class:current={index === nav.index}
					class:done={index < nav.index}
					aria-current={index === nav.index ? 'step' : undefined}
				>
					<DesignIcon
						name={item.kind === 'walk' ? 'walk' : item.kind === 'board' ? 'jeepney' : 'flag'}
					/>
					<span><strong>{item.text}</strong>{item.detail}</span>
				</li>
			{/each}
		</ol>
	</section>
{/if}

<style>
	.nav,
	section {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	h2 {
		font-size: 1.25rem;
		font-weight: 700;
		line-height: 1.25;
	}

	h3 {
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.3;
	}

	p {
		margin-top: 0.25rem;
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	.main {
		color: var(--theme-text);
		font-size: 1rem;
	}

	.actions {
		display: flex;
		gap: 0.5rem;
	}

	.actions :global(.button) {
		flex: 1 1 0;
	}

	li {
		display: flex;
		gap: 0.75rem;
		padding-block: 0.5rem;
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	li strong {
		display: block;
		color: var(--theme-text);
		font-weight: 600;
	}

	.done strong {
		color: inherit;
	}

	.current {
		margin-inline: -0.625rem;
		padding-inline: 0.625rem;
		border-radius: 0.5rem;
		background: var(--theme-accent-soft);
	}
</style>

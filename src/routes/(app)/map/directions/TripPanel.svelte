<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import EntitySkeleton from '#lib/components/EntitySkeleton.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import { JEEPNEY_FARE_NOTE } from '#lib/constants/map/jeepney-routes.js';
	import type { TripEnd } from '#lib/stores/new/map/DirectionsStore.svelte.js';
	import { formatDistance, formatDuration } from '#lib/utils/campus/campus-route.js';
	import { copyTextToClipboard } from '#lib/utils/clipboard.js';
	import { darkenForWhiteText } from '#lib/utils/color-contrast.js';
	import {
		getDirectionsStore,
		getMapStore,
		getToast,
		getUserLocation
	} from '#lib/utils/context.js';
	import { getGoogleMapsPinUrl } from '#lib/utils/google-maps-links.js';
	import MapPicker from './MapPicker.svelte';
	import TripChoices from './TripChoices.svelte';
	import TripPlan from './TripPlan.svelte';
	import TripSteps from './TripSteps.svelte';
	import { arrivalLabel, rideLegs, type Way, wayDetail, wayParts, wayTitle } from './trip.js';
	import { MAX_STOPS, type Trip } from './trip.svelte.js';

	/** Under From and To: how long the trip takes, its steps, and other ways. */
	type Plan = Awaited<ReturnType<Trip['plan']>>;
	type Props = { trip: Trip; onplan: (plan: Plan) => void; onstart: () => void };
	let { trip, onplan, onstart }: Props = $props();

	/** Web: a computer is for planning, so it shares the trip instead. */
	const web = new MediaQuery('min-width: 64rem');

	const directions = getDirectionsStore();
	const userLocation = getUserLocation();
	const map = getMapStore();
	const toastStore = getToast();

	/** Choosing an end: the list for it replaces the trip. */
	const choosing = $derived<TripEnd | null>(
		directions.picking === 'via'
			? null
			: (directions.picking ?? (!trip.hasDestination ? 'to' : !trip.hasStart ? 'from' : null))
	);

	/** What the trip is made of, or why it is the pick. */
	function note(ways: Way[], way: Way, places: { name: string }[]): string | null {
		if (way.id === 'jeep') return null;
		if (places.length > 2) {
			return way.legs
				.map(
					(leg, i) =>
						`${i > 0 ? 'then ' : ''}${formatDuration(leg.seconds)} to ${places[i + 1].name}`
				)
				.join(', ');
		}
		if (way !== ways[0]) return null;
		return ways.length > 1
			? 'Walking is fastest.'
			: 'Walking is fastest. No jeep route saves time here.';
	}

	async function copy() {
		try {
			await copyTextToClipboard(location.href);
			toastStore.show('Link copied', 'success');
		} catch {
			toastStore.show("Couldn't copy the link. Try again.", 'error');
		}
	}
</script>

{#snippet mapButton(end: TripEnd)}
	<div class="grid" data-sheet-peek-end>
		<Button kind="secondary" onclick={() => directions.pickOnMap(end)}>
			{#snippet icon()}<DesignIcon name="pin" />{/snippet}
			Pick on the map
		</Button>
	</div>
{/snippet}

{#if directions.onMap}
	<MapPicker {trip} />
{:else if choosing === 'to'}
	<h2>Where to?</h2>
	<TripChoices {trip} end="to" />
	{@render mapButton('to')}
{:else if choosing === 'from'}
	<div role="status">
		<h2>{userLocation.failure ? 'Where are you starting from?' : 'Start from'}</h2>
		{#if userLocation.failure}
			<p>{userLocation.failure} You can also pick a place.</p>
		{:else if userLocation.isTracking && !directions.picking}
			<p>Waiting for your location. You can also pick a place.</p>
		{/if}
	</div>
	<TripChoices {trip} end="from" />
	{#if userLocation.failure}
		<Button onclick={() => directions.pickOnMap('from')}>
			{#snippet icon()}<DesignIcon name="pin" />{/snippet}
			Choose starting point
		</Button>
		<div class="grid" data-sheet-peek-end>
			<Button kind="secondary" onclick={() => userLocation.requestLocation()}>
				{#snippet icon()}<DesignIcon name="retry" />{/snippet}
				Try my location again
			</Button>
		</div>
	{:else}
		{@render mapButton('from')}
	{/if}
{:else}
	<svelte:boundary>
		{#snippet pending()}
			<p role="status">Finding the best ways there…</p>
			<EntitySkeleton variant="detail" label="" />
		{/snippet}
		{#snippet failed(_, retry)}
			<div role="status">
				<h2>Couldn’t load the campus paths</h2>
				<p>Check your connection and try again.</p>
			</div>
			<div class="pair" data-sheet-peek-end>
				<Button onclick={retry}>
					{#snippet icon()}<DesignIcon name="retry" />{/snippet}
					Try again
				</Button>
				<Button kind="secondary" href="/map">
					{#snippet icon()}<DesignIcon name="close" />{/snippet}
					Close
				</Button>
			</div>
		{/snippet}
		{@const plan = await trip.plan()}
		<TripPlan {plan} {onplan} />
		{#if plan?.selected}
			{@const { ways, selected: way, places } = plan}
			{@const parts = wayParts(way)}
			{@const why = note(ways, way, places)}
			<div>
				<h2 class="big">
					{way.id === 'jeep' ? 'About ' : ''}{wayTitle(way)}{places.length > 2
						? `, ${formatDistance(way.meters)}`
						: ''}
				</h2>
				{#if places.length === 2}
					<p class="arrive">
						{formatDistance(way.meters)}, arrives about {arrivalLabel(way.seconds)}
					</p>
					{#if why}<p>{why}</p>{/if}
				{/if}
			</div>
			{#if parts.length > 1}
				<ul class="bar" aria-label="Parts of the trip">
					{#each parts as part, i (i)}
						<li
							class={part.kind}
							style:flex-grow={Math.max(part.seconds, 120)}
							style:background={part.color && darkenForWhiteText(part.color)}
						>
							<DesignIcon
								name={part.kind === 'walk' ? 'walk' : part.kind === 'wait' ? 'clock' : 'jeepney'}
								size={16}
							/>
							<span class="sr-only">{part.kind}</span>
							{formatDuration(part.seconds)}
						</li>
					{/each}
				</ul>
			{/if}
			{#if places.length > 2 && why}<p>{why}</p>{/if}
			{#if way.id === 'jeep'}
				<TripSteps
					journey={way}
					places={places.slice(1).map((place) => place.name)}
					onstop={(at) => at && map.centerMarker(at, 18)}
				/>
			{/if}
			<div class="pair" data-sheet-peek-end>
				{#if web.current}
					<Button onclick={copy}>
						{#snippet icon()}<DesignIcon name="copy" />{/snippet}
						Copy link
					</Button>
				{:else}
					<Button onclick={onstart}>
						{#snippet icon()}<DesignIcon name="start" />{/snippet}
						Start
					</Button>
				{/if}
				{#if trip.stops.length < MAX_STOPS}
					<Button kind="secondary" onclick={() => (directions.picking = 'via')}>
						{#snippet icon()}<DesignIcon name="plus" />{/snippet}
						Add stop
					</Button>
				{/if}
			</div>
			{#if ways.length > 1}
				<section aria-labelledby="other-ways">
					<h3 id="other-ways">Other ways</h3>
					<ul>
						{#each ways.filter((other) => other !== way) as other (other.id)}
							<Row title={wayTitle(other)} detail={wayDetail(other)}>
								{#snippet icon()}
									<DesignIcon name={other.id === 'walk' ? 'walk' : 'jeepney'} size={22} />
								{/snippet}
								{#snippet trailing()}
									<Button
										kind="soft"
										size="small"
										aria-label={`See the way that takes ${wayTitle(other)}`}
										onclick={() => void trip.choose(other.id)}
									>
										See
									</Button>
								{/snippet}
							</Row>
						{/each}
					</ul>
				</section>
			{/if}
			<p class="small">
				Times are estimates. We can’t see where jeeps are right now.
				{#if way.id === 'jeep'}
					{rideLegs(way)[0]?.fare
						? JEEPNEY_FARE_NOTE
						: 'Town jeep fares depend on distance, so ask the driver.'}
				{/if}
			</p>
		{:else if plan}
			{@const startOutside = plan.problem === 'origin-off-network'}
			{@const outside = startOutside || plan.problem === 'destination-off-network'}
			{@const end = plan.places[plan.places.length - 1]}
			<div role="status">
				<h2>
					{outside
						? `That ${startOutside ? 'start' : 'place'} is outside our map`
						: 'No path found'}
				</h2>
				<p>
					{outside
						? 'We only map campus paths, so we can’t plan this trip yet.'
						: 'No campus path in our map connects these two. It may still be walkable.'}
				</p>
			</div>
			<Button onclick={() => directions.pickOnMap(startOutside ? 'from' : 'to')}>
				{#snippet icon()}<DesignIcon name="pin" />{/snippet}
				Choose {startOutside ? 'a start' : 'a place'} on campus
			</Button>
			<div class="grid" data-sheet-peek-end>
				<Button
					kind="secondary"
					href={getGoogleMapsPinUrl(end.lat, end.lon, end.name)}
					target="_blank"
				>
					{#snippet icon()}<DesignIcon name="external" />{/snippet}
					Open in Google Maps
				</Button>
			</div>
		{/if}
	</svelte:boundary>
{/if}

<style>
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
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	h2 + p {
		margin-top: 0.25rem;
	}

	.arrive {
		color: var(--theme-text);
		font-size: 1rem;
	}

	.arrive + p {
		margin-top: 0.25rem;
	}

	.small {
		font-size: 0.75rem;
	}

	.grid {
		display: grid;
	}

	.pair {
		display: flex;
		gap: 0.5rem;
	}

	.pair :global(.button) {
		flex: 1 1 0;
	}

	.bar {
		display: flex;
		gap: 0.25rem;
	}

	.bar li {
		display: inline-flex;
		flex: 1 0 auto;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
		min-height: 2.375rem;
		padding-inline: 0.5rem;
		border: 1px solid transparent;
		border-radius: 0.5rem;
		background: var(--theme-soft);
		font-size: 0.875rem;
		font-weight: 600;
		white-space: nowrap;
	}

	.bar:not(:has(.ride)) li {
		background: var(--theme-accent-soft);
		color: var(--theme-accent-text);
	}

	.bar .wait {
		border: 1px dashed var(--theme-line-strong);
		background: none;
	}

	.bar .ride {
		color: #fff;
	}

	@media (min-width: 64rem) {
		.big {
			font-size: 1.625rem;
			line-height: 1.2;
		}
	}
</style>

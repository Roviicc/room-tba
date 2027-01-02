<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Notice from '#lib/components/ui/Notice.svelte';
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import SegmentedTabs from '#lib/components/ui/SegmentedTabs.svelte';
	import { CAMPUS_DEFAULT_CAMERA } from '#lib/constants/map/terrain.js';
	import { WALK_LIMITS } from '#lib/constants/travel-modes.js';
	import { getWalkingRoute } from '#lib/functions/directions.remote.js';
	import { getRoomIdByCode } from '#lib/functions/rooms.remote.js';
	import { formatDuration } from '#lib/utils/campus/campus-route.js';
	import {
		getMapStore,
		getPlannerStore,
		getTermStore,
		getTravelTimeStore,
		getUserLocation
	} from '#lib/utils/context.js';
	import { roundedPoint } from '#lib/utils/nearby.js';
	import { findNextClass } from '#lib/utils/planner/today-agenda.js';
	import PlacePicker from './PlacePicker.svelte';

	let { onclose }: { onclose: () => void } = $props();

	const travelTime = getTravelTimeStore();
	const map = getMapStore();
	const userLocation = getUserLocation();
	const plannerStore = getPlannerStore();
	const termStore = getTermStore();

	const phone = new MediaQuery('max-width: 47.99rem');
	let listing = $state(false);

	/** Asked for the location; start as soon as it arrives. */
	let waiting = $state(false);
	function startFromMe() {
		const coords = userLocation.coords;
		if (coords) {
			travelTime.setOrigin(coords[1], coords[0], 'Your location');
			waiting = false;
			return;
		}
		waiting = true;
		userLocation.requestLocation();
	}
	$effect(() => {
		if (waiting && userLocation.coords) startFromMe();
	});

	const limit = $derived(travelTime.limit);
	const reached = $derived(travelTime.reached.filter((place) => place.minutes <= limit));
	const inReach = $derived(
		(['building', 'dorm'] as const)
			.flatMap((kind) => {
				const n = reached.filter((place) => place.kind === kind).length;
				return n === 0 ? [] : [`${n} ${kind}${n === 1 ? '' : 's'}`];
			})
			.join(' and ') || 'No building or dorm'
	);
	const areas = $derived(WALK_LIMITS.filter((minutes) => minutes <= limit));

	// The next class, seen from here.
	const next = $derived(
		findNextClass(plannerStore.activePlan?.sections ?? [], termStore.activeTerm, new Date())
	);
	async function classWalk(code: string, origin: { lat: number; lng: number } | null) {
		if (!origin) return null;
		const id = await getRoomIdByCode(code);
		if (!id) return null;
		const { plan } = await getWalkingRoute({
			from: roundedPoint([origin.lng, origin.lat]),
			to: { type: 'room', id: String(id) }
		});
		return plan.status === 'ok' ? { id, seconds: plan.route.seconds } : null;
	}
</script>

{#snippet rows(places: typeof reached)}
	<ul class="places">
		{#each places as place (`${place.kind}:${place.name}`)}
			<li>
				<DesignIcon name={place.kind} size={22} />
				<span>{place.name}</span>
				<strong>{place.minutes} min</strong>
			</li>
		{/each}
	</ul>
{/snippet}

{#if travelTime.status === 'outside'}
	<PanelHeader title="No campus paths here" {onclose} />
	<p>Room TBA only knows the walkways on and around campus. Choose a point closer in.</p>
	<Button
		onclick={() => {
			travelTime.origin = null;
			travelTime.choosing = true;
			map.flyTo({
				center: CAMPUS_DEFAULT_CAMERA.center,
				zoom: CAMPUS_DEFAULT_CAMERA.zoom
			});
		}}
	>
		{#snippet icon()}<DesignIcon name="locate" />{/snippet}
		Back to campus
	</Button>
{:else if travelTime.choosing || !travelTime.origin}
	<PanelHeader title="Where are you starting from?" {onclose} />
	<PlacePicker onpick={(place) => travelTime.setOrigin(place.lat, place.lon, place.name)} />
	<Button onclick={startFromMe}>
		{#snippet icon()}<DesignIcon name="locate" />{/snippet}
		Use my location
	</Button>
	<p role={waiting ? 'status' : undefined}>
		{waiting && !userLocation.failure ? 'Finding you…' : 'Or tap any spot on the map.'}
	</p>
{:else if listing}
	<PanelHeader
		title={`Within ${limit} minutes`}
		detail={inReach}
		onclose={() => (listing = false)}
	/>
	{@render rows(reached)}
{:else}
	<PanelHeader title="Walking time" {onclose} />
	<div class="start">
		<DesignIcon name="pin" size={22} />
		<div>
			<strong>{travelTime.origin.label}</strong>
			<p>Starting point</p>
		</div>
		<Button
			kind="soft"
			size="small"
			aria-label="Change the starting point"
			onclick={() => (travelTime.choosing = true)}
		>
			Change
		</Button>
	</div>
	{#if travelTime.status === 'error'}
		<Notice
			icon="offline"
			title="Couldn’t load the campus paths"
			detail="Check your connection, then try again."
		/>
		<Button onclick={() => (travelTime.attempt += 1)}>
			{#snippet icon()}<DesignIcon name="retry" />{/snippet}
			Try again
		</Button>
	{:else}
		<SegmentedTabs
			label="How long to walk"
			tabs={WALK_LIMITS.map((minutes) => ({
				id: String(minutes),
				label: `${minutes} min`
			}))}
			active={String(limit)}
			onselect={(id) => (travelTime.limit = Number(id) as typeof limit)}
		/>
		<div class="reach" role="status">
			{#if travelTime.status === 'loading'}
				<strong>Finding what’s in reach…</strong>
			{:else}
				<strong>{inReach} in reach</strong>
			{/if}
			<ul class="key">
				{#each areas as minutes, i (minutes)}
					<li><span class="area-{minutes}"></span>{i * 5}–{minutes} min</li>
				{/each}
			</ul>
		</div>
		{#if !phone.current}
			{@render rows(reached.slice(0, 5))}
		{/if}
		{#if next?.roomCode}
			{@const { roomCode } = next}
			<svelte:boundary>
				{#snippet pending()}{/snippet}
				{#snippet failed()}{/snippet}
				{@const walk = await classWalk(roomCode, travelTime.origin)}
				{#if walk}
					<ul>
						<Row
							title={`Next: ${next.courseCode} ${next.type} ${next.section}`}
							detail={`${roomCode}, ${formatDuration(walk.seconds)} walk${walk.seconds > limit * 60 ? `, farther than ${limit} min` : ''}`}
						>
							{#snippet icon()}<DesignIcon name="class" size={22} />{/snippet}
							{#snippet trailing()}
								<Button
									kind="soft"
									size="small"
									aria-label={`Go to ${roomCode}`}
									href={`/map/directions?to=room:${walk.id}&name=${encodeURIComponent(roomCode)}`}
								>
									Go
								</Button>
							{/snippet}
						</Row>
					</ul>
				{/if}
			</svelte:boundary>
		{/if}
		{#if reached.length > (phone.current ? 0 : 5)}
			<Button kind="secondary" onclick={() => (listing = true)}>
				{#snippet icon()}<DesignIcon name="list" />{/snippet}
				{phone.current ? 'See the list' : 'See all'}
			</Button>
		{/if}
	{/if}
{/if}

<style>
	p {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	strong {
		font-weight: 600;
		line-height: 1.3;
	}

	.start {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}

	.start div {
		flex: 1;
		min-width: 0;
	}

	.reach {
		display: grid;
		gap: 0.5rem;
		font-size: 0.875rem;
	}

	.key {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.875rem;
		color: var(--theme-text-muted);
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1.3;
	}

	.key li {
		display: flex;
		align-items: center;
		gap: 0.375rem;
	}

	.key span {
		width: 0.875rem;
		height: 0.875rem;
		border-radius: 50%;
		background: var(--theme-pin-class);
	}

	/* As strong as each area is on the map. */
	.area-5 {
		opacity: 0.35;
	}

	.area-10 {
		opacity: 0.19;
	}

	.area-15 {
		opacity: 0.1;
	}

	.places li {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 2.9375rem;
		font-size: 1rem;
		line-height: 1.4;
	}

	.places li:not(:last-child) {
		border-bottom: 1px solid var(--theme-line);
	}

	.places span {
		flex: 1;
		min-width: 0;
	}

	.places strong {
		font-size: 0.875rem;
	}
</style>

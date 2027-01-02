<script lang="ts">
	import { onDestroy } from 'svelte';
	import InfoPanel from '#lib/components/new/InfoPanel.svelte';
	import { getRoomById } from '#lib/functions/rooms.remote.js';
	import {
		getDirectionsStore,
		getMapStore,
		getSearchInfo,
		getUserLocation
	} from '#lib/utils/context.js';
	import { pointsBounds } from '#lib/utils/map/map-fit.js';
	import NavigationBanner from './NavigationBanner.svelte';
	import NavigationBar from './NavigationBar.svelte';
	import { Navigation } from './navigation.svelte.js';
	import PickerPin from './PickerPin.svelte';
	import TripFields from './TripFields.svelte';
	import TripPanel from './TripPanel.svelte';
	import { Trip } from './trip.svelte.js';
	import type { Way } from './trip.js';

	const directions = getDirectionsStore();
	const map = getMapStore();
	const userLocation = getUserLocation();
	const trip = new Trip();

	/** What stands over the panel: the From and To card, or the banner. */
	let topHeight = $state(0);
	let current = $state.raw<Awaited<ReturnType<Trip['plan']>>>(null);
	const way = $derived(current?.selected ?? null);
	const roomId = $derived(
		trip.ends && 'type' in trip.ends.to && trip.ends.to.type === 'room'
			? String(trip.ends.to.id)
			: null
	);
	const nav = new Navigation(() => ({
		way: way as Way,
		places: current?.places ?? []
	}));

	// The place it was opened from is no longer the one thing on the map.
	getSearchInfo().clearSearch();
	onDestroy(directions.reset);

	function frame() {
		const points = way?.legs.flatMap((leg) => leg.coordinates) ?? [];
		const ends = (current?.places ?? []).map(({ lat, lon }): [number, number] => [lon, lat]);
		const bounds = pointsBounds([...points, ...ends]);
		if (bounds) map.fitBounds(bounds, { maxZoom: 18, top: topHeight + 56 });
	}

	// Once per plan, so going back to it or adding a stop shows all of it.
	let framed: string | null = null;
	$effect(() => {
		if (!way || directions.navigating || directions.onMap) return;
		const key = JSON.stringify([
			way.id,
			Math.round(way.meters),
			current?.places.map((p) => p.name)
		]);
		if (framed === key || !map.getRawInstance()) return;
		// The sheet settles first, or what it covers is counted wrong.
		const timer = setTimeout(() => {
			framed = key;
			frame();
		}, 180);
		return () => clearTimeout(timer);
	});

	function start() {
		directions.start();
		recenter();
	}

	function recenter() {
		userLocation.followMode = 'off';
		userLocation.cycleFollow(map);
	}

	function exit() {
		userLocation.followMode = 'off';
		directions.reset();
		frame();
	}
</script>

<div class="trip" style:--search-block="{topHeight + 12}px">
	{#if directions.navigating && way && current}
		<svelte:boundary>
			{#snippet pending()}{/snippet}
			{#snippet failed()}{/snippet}
			{@const room = roomId ? await getRoomById(roomId) : null}
			<NavigationBanner
				{nav}
				{room}
				destination={current.places.at(-1)?.name ?? 'your destination'}
				onoverview={() => {
					userLocation.followMode = 'off';
					frame();
				}}
				onrecenter={recenter}
				bind:height={topHeight}
			/>
			<InfoPanel>
				<NavigationBar
					{nav}
					{room}
					onexit={exit}
					onreroute={() => {
						directions.restart();
						void trip.set('from', null);
					}}
					onwalk={way.id === 'jeep'
						? () => {
								directions.restart();
								void trip.choose('walk');
							}
						: undefined}
				/>
			</InfoPanel>
		</svelte:boundary>
	{:else}
		{#if directions.onMap}
			<PickerPin />
		{:else}
			<TripFields {trip} bind:height={topHeight} />
		{/if}
		<InfoPanel>
			<TripPanel {trip} onplan={(plan) => (current = plan)} onstart={start} />
		</InfoPanel>
	{/if}
</div>

<style>
	.trip {
		display: contents;
	}
</style>

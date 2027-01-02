<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { onMount } from 'svelte';
	import InfoPanel from '#lib/components/new/InfoPanel.svelte';
	import PageStatus from '#lib/components/place/PageStatus.svelte';
	import {
		getStopWalks,
		getTransitRoute,
		getTransitRoutes
	} from '#lib/functions/transit.remote.js';
	import { getMapStore, getUserLocation } from '#lib/utils/context.js';
	import { routesAtStop } from '#lib/utils/transit/transit-direction.js';
	import { transitStopKey } from '#lib/utils/transit/transit-reports.js';
	import { roundedPoint } from '#lib/utils/nearby.js';
	import JeepStop from './JeepStop.svelte';

	const { params } = $props();
	const map = getMapStore();
	const userLocation = getUserLocation();

	const index = $derived(Number(params.stop) - 1);
	const route = $derived(getTransitRoute(params.route));

	afterNavigate(centerStop);

	onMount(async () => {
		if (navigating.type) return;
		await centerStop();
	});

	async function centerStop() {
		const stop = (await route).stops[index];
		if (stop) map.centerMarker([stop.lon, stop.lat], 17);
	}
</script>

<InfoPanel>
	<svelte:boundary>
		{#snippet pending()}<PageStatus />{/snippet}
		{#snippet failed(error, retry)}<PageStatus failed {error} {retry} />{/snippet}
		{@const stop = (await route).stops[index]}
		{@const coords = userLocation.coords}
		{#if stop}
			<JeepStop
				route={await route}
				{index}
				reversed={page.url.searchParams.get('dir') === 'reverse'}
				entries={routesAtStop(await getTransitRoutes(), stop)}
				walk={coords ? (await getStopWalks(roundedPoint(coords)))[transitStopKey(stop)] : undefined}
			/>
		{:else}
			<PageStatus error={{ status: 404 }} />
		{/if}
	</svelte:boundary>
</InfoPanel>

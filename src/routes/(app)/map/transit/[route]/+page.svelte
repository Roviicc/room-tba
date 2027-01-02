<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { onMount } from 'svelte';
	import InfoPanel from '#lib/components/new/InfoPanel.svelte';
	import PageStatus from '#lib/components/place/PageStatus.svelte';
	import { getStopWalks, getTransitRoute } from '#lib/functions/transit.remote.js';
	import { getMapStore, getUserLocation } from '#lib/utils/context.js';
	import { pointsBounds } from '#lib/utils/map/map-fit.js';
	import { roundedPoint } from '#lib/utils/nearby.js';
	import TransitRoute from './TransitRoute.svelte';

	const { params } = $props();
	const map = getMapStore();
	const userLocation = getUserLocation();

	const route = $derived(getTransitRoute(params.route));
	const reversed = $derived(page.url.searchParams.get('dir') === 'reverse');

	/** The other way of this route, or the bus back. */
	function chooseWay(id: string) {
		const url = new URL(page.url.href);
		if (id === 'reverse') url.searchParams.set('dir', 'reverse');
		else url.searchParams.delete('dir');
		if (id !== 'forward' && id !== 'reverse') {
			url.pathname = `/map/transit/${encodeURIComponent(id)}`;
		}
		void goto(url, { replaceState: true, reset: false });
	}

	afterNavigate(({ from, to }) => {
		if (from?.url.pathname !== to?.url.pathname) void fitRoute();
	});

	onMount(async () => {
		if (navigating.type) return;
		await fitRoute();
	});

	async function fitRoute() {
		const { stops } = await route;
		const bounds = pointsBounds(stops.map(({ lon, lat }) => [lon, lat]));
		if (bounds) map.fitBounds(bounds);
	}
</script>

<InfoPanel>
	<svelte:boundary>
		{#snippet pending()}<PageStatus />{/snippet}
		{#snippet failed(error, retry)}<PageStatus failed {error} {retry} />{/snippet}
		<TransitRoute
			route={await route}
			{reversed}
			allStops={page.url.searchParams.get('view') === 'stops'}
			ontab={chooseWay}
			coords={userLocation.coords}
			walks={userLocation.coords ? await getStopWalks(roundedPoint(userLocation.coords)) : {}}
		/>
	</svelte:boundary>
</InfoPanel>

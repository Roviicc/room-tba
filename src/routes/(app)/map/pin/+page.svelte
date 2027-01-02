<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import InfoPanel from '#lib/components/new/InfoPanel.svelte';
	import PageStatus from '#lib/components/place/PageStatus.svelte';
	import { getMapStore, getSearchInfo } from '#lib/utils/context.js';
	import { parseSpot } from '#lib/utils/map/dropped-pin.js';
	import DroppedPin from './DroppedPin.svelte';

	const map = getMapStore();
	const searchInfo = getSearchInfo();
	const at = $derived(parseSpot(page.url.searchParams.get('at')));

	$effect(() => {
		const spot = at;
		untrack(() => {
			searchInfo.clearSearch();
			if (spot) map.centerMarker([spot.lon, spot.lat]);
		});
	});
</script>

<svelte:head>
	<title>Dropped pin | Room TBA</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<InfoPanel>
	{#if at}
		<svelte:boundary>
			{#snippet pending()}<PageStatus />{/snippet}
			{#snippet failed()}<DroppedPin {at} spots={[]} />{/snippet}
			<DroppedPin {at} />
		</svelte:boundary>
	{:else}
		<PageStatus error={{ status: 404 }} />
	{/if}
</InfoPanel>

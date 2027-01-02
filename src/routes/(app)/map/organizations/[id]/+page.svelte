<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { navigating } from '$app/state';
	import PageStatus from '#lib/components/place/PageStatus.svelte';
	import InfoPanel from '#lib/components/new/InfoPanel.svelte';
	import OrgResult from './OrgResult.svelte';
	import { getBuildingById } from '#lib/functions/buildings.remote.js';
	import { getOrgById } from '#lib/functions/organizations.remote.js';
	import { getMapStore, getSearchInfo } from '#lib/utils/context.js';
	import { onMount } from 'svelte';

	const { params } = $props();
	const searchInfo = getSearchInfo();
	const map = getMapStore();

	const org = $derived(getOrgById(params.id));

	afterNavigate(syncSearchView);

	onMount(async () => {
		if (navigating.type) return;
		await syncSearchView();
	});

	async function syncSearchView() {
		const orgRes = await org;
		const at =
			orgRes.lat != null || !orgRes.buildingId
				? orgRes
				: await getBuildingById(String(orgRes.buildingId));
		if (at.lon && at.lat) map.centerMarker([at.lon, at.lat]);
		searchInfo.updateQuery({
			category: 'organization',
			type: 'result',
			value: orgRes.name
		});
	}
</script>

<InfoPanel>
	<svelte:boundary>
		{#snippet failed(error, retry)}<PageStatus failed {error} {retry} />{/snippet}
		{#snippet pending()}<PageStatus />{/snippet}
		<OrgResult organization={await org} />
	</svelte:boundary>
</InfoPanel>

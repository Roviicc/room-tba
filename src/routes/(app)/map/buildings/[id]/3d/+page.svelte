<script lang="ts">
	import Building3DViewer from '#lib/components/Building3DViewer.svelte';
	import InfoPanel from '#lib/components/new/InfoPanel.svelte';
	import PageStatus from '#lib/components/place/PageStatus.svelte';
	import { getBuildingById } from '#lib/functions/buildings.remote.js';

	const { params } = $props();
</script>

<svelte:head>
	<title>3D view | Room TBA</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<svelte:boundary>
	{#snippet failed(error, retry)}
		<InfoPanel><PageStatus failed {error} {retry} /></InfoPanel>
	{/snippet}
	{#snippet pending()}<InfoPanel><PageStatus /></InfoPanel>{/snippet}
	{#key params.id}
		<Building3DViewer building={await getBuildingById(params.id)} />
	{/key}
</svelte:boundary>

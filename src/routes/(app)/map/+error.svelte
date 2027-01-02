<script lang="ts">
	import { page } from '$app/state';
	import InfoPanel from '#lib/components/new/InfoPanel.svelte';
	import PageStatus from '#lib/components/place/PageStatus.svelte';
</script>

<svelte:head>
	<title>{page.status === 404 ? 'Place not found' : 'Something went wrong'} | Room TBA</title>
	<meta name="robots" content="noindex,follow" />
</svelte:head>

<InfoPanel>
	<PageStatus failed error={{ status: page.status }} />
</InfoPanel>

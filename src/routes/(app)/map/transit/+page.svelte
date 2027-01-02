<script lang="ts">
	import InfoPanel from '#lib/components/new/InfoPanel.svelte';
	import PageStatus from '#lib/components/place/PageStatus.svelte';
	import RouteList from './RouteList.svelte';
</script>

<InfoPanel>
	<svelte:boundary>
		{#snippet pending()}<PageStatus />{/snippet}
		{#snippet failed(_, retry)}<PageStatus failed {retry} />{/snippet}
		<RouteList />
	</svelte:boundary>
</InfoPanel>

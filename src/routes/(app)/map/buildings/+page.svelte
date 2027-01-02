<script lang="ts">
	import InfoPanel from '#lib/components/new/InfoPanel.svelte';
	import PageStatus from '#lib/components/place/PageStatus.svelte';
	import SpotBrowser from '#lib/components/place/SpotBrowser.svelte';
</script>

<InfoPanel>
	<svelte:boundary>
		{#snippet pending()}<PageStatus />{/snippet}
		{#snippet failed(error, retry)}<PageStatus failed {error} {retry} />{/snippet}
		<SpotBrowser kind="building" title="Buildings" noun="building" plural="buildings" />
	</svelte:boundary>
</InfoPanel>

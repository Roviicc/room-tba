<script lang="ts">
	import InfoPanel from '#lib/components/new/InfoPanel.svelte';
	import PageStatus from '#lib/components/place/PageStatus.svelte';
	import ExplorePanel from './ExplorePanel.svelte';
</script>

<InfoPanel peekRatio={0.55}>
	<svelte:boundary>
		{#snippet pending()}<PageStatus />{/snippet}
		{#snippet failed(error, retry)}<PageStatus failed {error} {retry} />{/snippet}
		<ExplorePanel />
	</svelte:boundary>
</InfoPanel>

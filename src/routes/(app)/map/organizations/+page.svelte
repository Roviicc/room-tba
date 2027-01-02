<script lang="ts">
	import InfoPanel from '#lib/components/new/InfoPanel.svelte';
	import PageStatus from '#lib/components/place/PageStatus.svelte';
	import SpotBrowser from '#lib/components/place/SpotBrowser.svelte';
</script>

<InfoPanel>
	<svelte:boundary>
		{#snippet pending()}<PageStatus />{/snippet}
		{#snippet failed(error, retry)}<PageStatus failed {error} {retry} />{/snippet}
		<SpotBrowser
			kind="organization"
			title="Student orgs"
			noun="student org"
			plural="student orgs"
		/>
	</svelte:boundary>
</InfoPanel>

<script lang="ts">
	import { page } from '$app/state';
	import InfoPanel from '#lib/components/new/InfoPanel.svelte';
	import PageStatus from '#lib/components/place/PageStatus.svelte';
	import SpotBrowser from '#lib/components/place/SpotBrowser.svelte';

	const LISTS = {
		food: { kind: 'food', title: 'Food & stores', noun: 'food place', plural: 'food places' },
		landmarks: { kind: 'landmark', title: 'Landmarks', noun: 'landmark', plural: 'landmarks' },
		services: { kind: 'service', title: 'Services', noun: 'service', plural: 'services' }
	} as const;
	const list = $derived(
		LISTS[page.url.searchParams.get('kind') as keyof typeof LISTS] ?? LISTS.landmarks
	);
</script>

<InfoPanel>
	<svelte:boundary>
		{#snippet pending()}<PageStatus />{/snippet}
		{#snippet failed(error, retry)}<PageStatus failed {error} {retry} />{/snippet}
		{#key list}<SpotBrowser {...list} />{/key}
	</svelte:boundary>
</InfoPanel>

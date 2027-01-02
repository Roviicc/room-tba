<script lang="ts">
	import InfoPanel from '#lib/components/new/InfoPanel.svelte';
	import SpotList from '#lib/components/place/SpotList.svelte';
	import type { PageData } from './$types';

	const { data }: { data: PageData } = $props();
	const items = $derived(
		data.items.map((item) => ({
			href: item.href,
			name: item.label,
			detail: null,
			icon: 'class'
		}))
	);
</script>

<InfoPanel>
	<SpotList
		title="Divisions"
		detail={`${items.length} ${items.length === 1 ? 'division' : 'divisions'}`}
		{items}
	/>
</InfoPanel>

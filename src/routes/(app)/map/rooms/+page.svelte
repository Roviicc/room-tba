<script lang="ts">
	import InfoPanel from '#lib/components/new/InfoPanel.svelte';
	import SpotList from '#lib/components/place/SpotList.svelte';
	import type { PageData } from './$types';

	const { data }: { data: PageData } = $props();
	const items = $derived(
		data.items.map((item) => ({
			href: item.href,
			name: item.label,
			detail: item.description ?? null,
			icon: 'class'
		}))
	);
</script>

<InfoPanel>
	<SpotList
		title="Rooms"
		detail={`${items.length} ${items.length === 1 ? 'room' : 'rooms'}`}
		{items}
	/>
</InfoPanel>

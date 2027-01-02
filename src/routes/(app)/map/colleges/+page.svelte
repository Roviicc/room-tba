<script lang="ts">
	import InfoPanel from '#lib/components/new/InfoPanel.svelte';
	import SpotList from '#lib/components/place/SpotList.svelte';
	import { splitTrailingAcronym } from '#lib/utils/directory-labels.js';
	import type { PageData } from './$types';

	const { data }: { data: PageData } = $props();
	const items = $derived(
		data.items.map((item) => ({
			href: item.href,
			name: splitTrailingAcronym(item.label).name,
			detail: splitTrailingAcronym(item.label).acronym,
			icon: 'class'
		}))
	);
</script>

<InfoPanel>
	<SpotList
		title="Colleges"
		detail={`${items.length} ${items.length === 1 ? 'college' : 'colleges'}`}
		{items}
	/>
</InfoPanel>

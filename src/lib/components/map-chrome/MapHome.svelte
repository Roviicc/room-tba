<script lang="ts">
	import NextClassCard from './NextClassCard.svelte';

	/** What the idle map says: your next class, if there is one today. */
	let { height = $bindable(0) }: { height?: number } = $props();
</script>

<aside class="map-card" aria-label="Campus overview" bind:offsetHeight={height}>
	<NextClassCard />
</aside>

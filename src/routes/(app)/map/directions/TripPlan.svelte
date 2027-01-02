<script lang="ts">
	import { untrack } from 'svelte';
	import type { Trip } from './trip.svelte.js';

	/** Hands a loaded plan up to the page, which frames it on the map. */
	type Plan = Awaited<ReturnType<Trip['plan']>>;
	let { plan, onplan }: { plan: Plan; onplan: (plan: Plan) => void } = $props();

	$effect(() => {
		const loaded = plan;
		untrack(() => onplan(loaded));
	});
</script>

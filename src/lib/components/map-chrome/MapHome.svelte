<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import { getLayersStore, getPlannerStore } from '#lib/utils/context.js';
	import { buildingsOfClasses, dayRouteHref } from '#lib/utils/planner/class-route.js';
	import { buildAgenda } from '#lib/utils/planner/today-agenda.js';
	import LocationNotice from './LocationNotice.svelte';
	import NextClassCard from './NextClassCard.svelte';

	/** What the idle map says: your next class, or where your classes are. */
	let { height = $bindable(0) }: { height?: number } = $props();

	const wide = new MediaQuery('min-width: 48rem');
	const layers = getLayersStore();
	const plannerStore = getPlannerStore();
	const sections = $derived(plannerStore.activePlan?.sections ?? []);
	const today = $derived(buildAgenda(sections, { days: 1 })[0]?.entries ?? []);
</script>

<aside class="map-card" aria-label="Campus overview" bind:offsetHeight={height}>
	{#if wide.current}<LocationNotice />{/if}
	<svelte:boundary>
		{#snippet pending()}{/snippet}
		{#snippet failed()}{/snippet}
		{#if layers.myClasses && sections.length > 0}
			{@const count = (await buildingsOfClasses(sections)).size}
			{@const href = await dayRouteHref(today)}
			<Card aria-label="My classes">
				<h2>Your classes are in {count} {count === 1 ? 'building' : 'buildings'}</h2>
				{#if href}
					<Button {href}>
						{#snippet icon()}<DesignIcon name="route" />{/snippet}
						See today’s class route
					</Button>
				{/if}
			</Card>
		{:else}
			<NextClassCard />
		{/if}
	</svelte:boundary>
</aside>

<style>
	h2 {
		font-size: 1.25rem;
		font-weight: 700;
		line-height: 1.25;
	}
</style>

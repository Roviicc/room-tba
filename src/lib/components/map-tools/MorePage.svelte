<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { getCampusSpots } from '#lib/functions/campus.remote.js';
	import { getMapToolsStore, getModalStore } from '#lib/utils/context.js';
	import {
		MAP_FILTERS,
		type MapFilter,
		type MapFilterId,
		MORE_FILTERS,
		PINNED
	} from '#lib/utils/map/map-filters.js';

	/** Phones list every category, since the row scrolls out of sight there. */
	let { all }: { all: boolean } = $props();

	const modalStore = getModalStore();
	const mapToolsStore = getMapToolsStore();

	const PHONE_ORDER: MapFilterId[] = [
		'buildings',
		'dorms',
		'food',
		'landmarks',
		'offices',
		'services',
		'jeepney',
		'events',
		'organizations',
		'colleges',
		'divisions',
		'classes'
	];
	const filters = $derived(
		all
			? PHONE_ORDER.flatMap((id) => [...MAP_FILTERS, ...MORE_FILTERS].filter((f) => f.id === id))
			: MORE_FILTERS
	);
</script>

{#snippet list(counts: Partial<Record<MapFilterId, number>>)}
	<ul class:grid={all}>
		{#each filters as filter (filter.id)}
			<li>
				<a href={filter.path} onclick={mapToolsStore.close}>
					<span class="icon"><DesignIcon name={filter.icon} /></span>
					<span class="label">{filter.label}</span>
					{#if counts[filter.id]}<span class="count">{counts[filter.id]}</span>{/if}
				</a>
			</li>
		{/each}
	</ul>
{/snippet}

<svelte:boundary>
	{#snippet pending()}{@render list({})}{/snippet}
	{#snippet failed()}{@render list({})}{/snippet}
	{@const spots = await getCampusSpots()}
	{@const count = (filter: MapFilter) =>
		spots.filter((spot) => spot.kind === PINNED[filter.id]).length}
	{@render list(Object.fromEntries(filters.map((filter) => [filter.id, count(filter)])))}
</svelte:boundary>
<Button kind="secondary" href="/map/add">
	{#snippet icon()}<DesignIcon name="edit" />{/snippet}
	Help improve the map
</Button>
<Button kind="secondary" onclick={() => modalStore.openModal('hotlines')}>
	{#snippet icon()}<DesignIcon name="info" />{/snippet}
	Emergency hotlines
</Button>

<style>
	a {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		box-sizing: border-box;
		width: 100%;
		min-height: 2.75rem;
		padding: 0.75rem 0.5rem;
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
		text-align: left;
		cursor: pointer;
	}

	a:hover {
		background: var(--theme-soft);
	}

	a:focus-visible {
		outline: 3px solid var(--theme-focus);
		outline-offset: -3px;
	}

	ul:not(.grid) > li:not(:last-child) {
		border-bottom: 1px solid var(--theme-line);
	}

	.icon {
		display: inline-flex;
		color: var(--theme-accent-text);
	}

	.label {
		flex: 1;
		min-width: 0;
	}

	.count {
		color: var(--theme-text-muted);
		font-weight: 400;
	}

	.grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}

	.grid a {
		gap: 0.5rem;
		padding: 0.75rem;
		border: 1px solid var(--theme-line);
		border-radius: var(--radius-xl);
	}
</style>

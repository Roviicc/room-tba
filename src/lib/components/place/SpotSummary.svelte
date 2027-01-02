<script lang="ts">
	import type { Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import { getMapStore } from '#lib/utils/context.js';
	import { pointsBounds } from '#lib/utils/map/map-fit.js';
	import type { ListItem } from './SpotList.svelte';

	/**
	 * What a filter chip left on the map: a few places, and the way to the rest.
	 * The full list is one tap further, so the map stays in use.
	 */
	type Props = {
		title: string;
		noun: string;
		plural: string;
		items: ListItem[];
		onlist: () => void;
		/** Ways to narrow it down; the map then is the list. */
		filters?: Snippet;
	};

	let { title, noun, plural, items, onlist, filters }: Props = $props();

	const map = getMapStore();
	const phone = new MediaQuery('max-width: 47.99rem');
	const summary = $derived(`${items.length} ${items.length === 1 ? noun : plural}`);
	const points = $derived(
		items.flatMap(({ lat, lon }): [number, number][] =>
			lat != null && lon != null ? [[lon, lat]] : []
		)
	);

	// Counted once the map has come to rest: opening a filter moves it first.
	let outside = $state(0);
	$effect(() => {
		const instance = map.getRawInstance();
		const all = points;
		if (!instance) return;
		const count = () => {
			outside = all.filter((point) => !map.inView(point)).length;
		};
		count();
		instance.on('moveend', count);
		return () => {
			instance.off('moveend', count);
		};
	});
	const noneHere = $derived(points.length > 0 && outside === points.length);

	function showAll() {
		const bounds = pointsBounds(points);
		if (bounds) map.fitBounds(bounds, { maxZoom: 17.5 });
	}

	const rows = $derived(
		filters && phone.current ? [] : filters ? items : items.slice(0, phone.current ? 2 : 5)
	);
</script>

{#if noneHere}
	<PanelHeader
		title={`No ${plural} in this area`}
		detail={`There ${points.length === 1 ? 'is 1' : `are ${points.length}`} on campus.`}
	/>
	<div class="pair" data-sheet-peek-end>
		<Button onclick={showAll}>
			{#snippet icon()}<DesignIcon name="map-line" />{/snippet}
			Show all {points.length}
		</Button>
		<Button kind="secondary" href="/map">
			{#snippet icon()}<DesignIcon name="close" />{/snippet}
			Clear filter
		</Button>
	</div>
{:else}
	<PanelHeader
		title={phone.current ? summary : title}
		detail={phone.current ? undefined : summary}
		onclose="/map"
	/>
	{#if filters}
		<div class="kinds" role="group" aria-label="Narrow down">{@render filters()}</div>
		{#if outside > 0}
			<p>{outside} {outside === 1 ? 'is' : 'are'} outside this view</p>
		{/if}
	{/if}
	{#if rows.length > 0}
		<ul data-sheet-peek-end={items.length <= rows.length || undefined}>
			{#each rows as item (item.href)}
				<Row title={item.name} detail={item.detail ?? undefined}>
					{#snippet icon()}<DesignIcon name={item.icon} size={22} />{/snippet}
					{#snippet trailing()}
						<Button kind="soft" size="small" aria-label={`View ${item.name}`} href={item.href}>
							View
						</Button>
					{/snippet}
				</Row>
			{/each}
		</ul>
	{/if}
	{#if filters}
		<div class={phone.current ? 'pair' : 'grid'} data-sheet-peek-end>
			<Button onclick={showAll}>
				{#snippet icon()}<DesignIcon name="map-line" />{/snippet}
				Show all {points.length}{phone.current ? '' : ' on the map'}
			</Button>
			{#if phone.current}
				<Button kind="secondary" onclick={onlist}>
					{#snippet icon()}<DesignIcon name="list" />{/snippet}
					See list
				</Button>
			{/if}
		</div>
	{:else if items.length > rows.length}
		<div class="grid" data-sheet-peek-end>
			<Button kind="secondary" onclick={onlist}>
				{#snippet icon()}<DesignIcon name="list" />{/snippet}
				See all {items.length}
			</Button>
		</div>
	{/if}
{/if}

<style>
	.grid,
	.pair {
		display: grid;
		gap: 0.5rem;
	}

	.pair {
		grid-template-columns: 1fr 1fr;
	}

	.kinds {
		display: flex;
		gap: 0.375rem;
		margin-inline: calc(var(--sheet-pad, 1rem) * -1);
		padding-inline: var(--sheet-pad, 1rem);
		overflow-x: auto;
		scrollbar-width: none;
	}

	.kinds > :global(*) {
		flex: none;
	}

	p {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}
</style>

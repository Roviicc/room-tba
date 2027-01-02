<script lang="ts">
	import { goto } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import Chip from '#lib/components/ui/Chip.svelte';
	import { DORM_KINDS, dormMatchesKind } from '#lib/constants/content/categories/building.js';
	import {
		normalizeOrgCategory,
		orgCategoryLabel,
		type OrgCategory
	} from '#lib/constants/content/categories/org.js';
	import { CAMPUS_CORE_BOUNDS } from '#lib/constants/map/terrain.js';
	import { getCampusSpots, getWalksFrom } from '#lib/functions/campus.remote.js';
	import { formatDuration } from '#lib/utils/campus/campus-route.js';
	import { getMapStore, getSheetStore, getUserLocation } from '#lib/utils/context.js';
	import { pointsBounds } from '#lib/utils/map/map-fit.js';
	import type { PinKind } from '#lib/utils/map/map-filters.js';
	import { roundedPoint, SPOT_ICONS } from '#lib/utils/nearby.js';
	import SpotList from './SpotList.svelte';
	import SpotSummary from './SpotSummary.svelte';

	/** Every place of one kind: a few of them beside the map, or the whole list. */
	type Props = { kind: PinKind; title: string; noun: string; plural: string };
	let { kind, title, noun, plural }: Props = $props();

	const map = getMapStore();
	const sheet = getSheetStore();
	const userLocation = getUserLocation();

	// A chip on the map opens a summary; Explore and a link open the list.
	const cameFrom = navigating.from?.route.id ?? null;
	// svelte-ignore state_referenced_locally
	let summary = $state(
		navigating.type !== null && kind !== 'organization' && cameFrom !== '/(app)/map/explore'
	);
	// svelte-ignore state_referenced_locally
	const openedAsSummary = summary;

	const all = $derived((await getCampusSpots()).filter((spot) => spot.kind === kind));
	const dormKind = $derived(
		DORM_KINDS.find((entry) => entry.id === page.url.searchParams.get('type')) ?? null
	);
	let category = $state<OrgCategory | null>(null);
	const shown = $derived(
		all.filter((spot) => {
			if (kind === 'dorm') {
				return dormMatchesKind(spot, dormKind?.id ?? null);
			}
			return category === null || normalizeOrgCategory(spot.category) === category;
		})
	);

	const walks = $derived(
		userLocation.coords ? await getWalksFrom(roundedPoint(userLocation.coords)) : {}
	);
	let chosenSort = $state<'nearest' | 'name' | null>(null);
	const sort = $derived(chosenSort ?? (userLocation.coords ? 'nearest' : 'name'));
	const items = $derived.by(() => {
		const rows = shown.map((spot) => ({
			...spot,
			icon: SPOT_ICONS[spot.kind],
			detail:
				[spot.detail, walks[spot.href] && `${formatDuration(walks[spot.href])} walk`]
					.filter(Boolean)
					.join(', ') || null
		}));
		const walk = (href: string) => walks[href] ?? Number.POSITIVE_INFINITY;
		return sort === 'nearest' ? rows.sort((a, b) => walk(a.href) - walk(b.href)) : rows;
	});
	const pinned = $derived(shown.filter((spot) => spot.lat != null).length);

	const dormKinds = $derived(
		kind === 'dorm'
			? DORM_KINDS.filter(({ id }) => all.some((spot) => dormMatchesKind(spot, id)))
			: []
	);
	/** Chips only where the list really mixes kinds (orgs, councils, papers). */
	const categories = $derived.by(() => {
		if (kind !== 'organization') return [];
		const counts = Map.groupBy(all, (spot) => normalizeOrgCategory(spot.category));
		return counts.size < 2
			? []
			: [...counts].flatMap(([id, rows]) => (id ? [{ id, count: rows.length }] : []));
	});

	function narrow(id: string) {
		const url = new URL(page.url.href);
		if (dormKind?.id === id) url.searchParams.delete('type');
		else url.searchParams.set('type', id);
		void goto(url, { replaceState: true });
	}

	// Frame the places of this kind once, when the page opens.
	let framed = false;
	$effect(() => {
		if (framed || !map.getRawInstance() || !summary) return;
		framed = true;
		const [[west, south], [east, north]] = CAMPUS_CORE_BOUNDS;
		const bounds = pointsBounds(
			shown.flatMap(({ lat, lon }): [number, number][] =>
				lat != null && lon != null && lon >= west && lon <= east && lat >= south && lat <= north
					? [[lon, lat]]
					: []
			)
		);
		if (bounds) map.fitBounds(bounds, { maxZoom: 17 });
	});

	function seeSummary() {
		summary = true;
		sheet.collapse();
	}

	function seeList() {
		summary = false;
		sheet.expand();
	}
</script>

{#snippet dormFilters()}
	{#each dormKinds as entry (entry.id)}
		<Chip active={entry.id === dormKind?.id} onclick={() => narrow(entry.id)}>{entry.label}</Chip>
	{/each}
{/snippet}
{#snippet orgFilters()}
	<div class="chips" role="group" aria-label="Filter by kind">
		<Chip active={category === null} onclick={() => (category = null)}>All</Chip>
		{#each categories as { id, count } (id)}
			<Chip active={category === id} onclick={() => (category = id)}>
				{orgCategoryLabel(id)}, {count}
			</Chip>
		{/each}
	</div>
{/snippet}

{#if summary && items.length > 0}
	<SpotSummary
		{title}
		noun={dormKind?.noun ?? noun}
		plural={dormKind ? `${dormKind.noun}s` : plural}
		{items}
		onlist={seeList}
		filters={kind === 'dorm' ? dormFilters : undefined}
	/>
{:else}
	<SpotList
		{title}
		detail={kind === 'organization'
			? `${shown.length} ${shown.length === 1 ? noun : plural}, ${pinned} on the map`
			: `${shown.length} on the map`}
		{items}
		sort={kind === 'organization' ? null : sort}
		onsort={(next) => (chosenSort = next)}
		onback={openedAsSummary ? seeSummary : '/map/explore'}
		filters={categories.length > 0 ? orgFilters : undefined}
	/>
{/if}

<style>
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
	}
</style>

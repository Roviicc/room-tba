<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';
	import PhotoCard from '#lib/components/ui/PhotoCard.svelte';
	import PhotoRow from '#lib/components/ui/PhotoRow.svelte';
	import { getCampusSpots, getWalksFrom } from '#lib/functions/campus.remote.js';
	import { formatDuration } from '#lib/utils/campus/campus-route.js';
	import { getUserLocation } from '#lib/utils/context.js';
	import { nearestSpots, roundedPoint, SPOT_ICONS, spotKind } from '#lib/utils/nearby.js';

	const userLocation = getUserLocation();
	const spots = $derived(await getCampusSpots());
	// The ones with a photo first, so the row is worth looking at.
	const landmarks = $derived(
		spots
			.filter((spot) => spot.kind === 'landmark')
			.toSorted((a, b) => Number(!a.image) - Number(!b.image))
			.slice(0, 8)
	);

	const categories = [
		{ id: 'buildings', label: 'Buildings', kind: 'building', href: '/map/buildings' },
		{ id: 'dorms', label: 'Dorms', kind: 'dorm', href: '/map/dorms' },
		{ id: 'food', label: 'Food', kind: 'food', href: '/map/places?kind=food' },
		{ id: 'landmarks', label: 'Landmarks', kind: 'landmark', href: '/map/places?kind=landmarks' },
		{ id: 'offices', label: 'Offices', kind: 'office', href: '/map/units' },
		{ id: 'colleges', label: 'Colleges', kind: null, href: '/map/colleges' }
	] as const;
	const count = (kind: (typeof categories)[number]['kind']) =>
		spots.filter((spot) => spot.kind === kind).length;

	// Only with a location already on hand: opening Explore never asks for one.
	const from = $derived(userLocation.coords && roundedPoint(userLocation.coords));
	const near = $derived(from ? nearestSpots(spots, from, 8) : []);
	const walks = $derived(from ? await getWalksFrom(from) : {});
</script>

<PanelHeader title="Explore campus" detail="See what’s around, no class needed" onclose="/map" />
<div class="categories">
	{#each categories as item (item.id)}
		<a href={item.href}>
			<span class={['icon', item.id]}>
				<DesignIcon name={item.kind ? SPOT_ICONS[item.kind] : 'class'} size={22} />
			</span>
			{count(item.kind) ? `${item.label}, ${count(item.kind)}` : item.label}
		</a>
	{/each}
</div>
{#if near.length > 0}
	<PhotoRow title="Near you" peekEnd>
		{#each near as spot (spot.href)}
			<PhotoCard
				title={spot.name}
				detail={walks[spot.href] ? `${formatDuration(walks[spot.href])} walk` : spotKind(spot)}
				image={spot.image}
				icon={SPOT_ICONS[spot.kind]}
				href={spot.href}
			/>
		{/each}
	</PhotoRow>
{/if}
{#if landmarks.length > 0}
	<PhotoRow title="Places to see" peekEnd={near.length === 0}>
		{#each landmarks as spot (spot.href)}
			<PhotoCard
				title={spot.name}
				detail={spotKind(spot)}
				image={spot.image}
				icon={SPOT_ICONS[spot.kind]}
				href={spot.href}
			/>
		{/each}
	</PhotoRow>
{/if}

<style>
	.categories {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.5rem;
	}

	.categories a {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
		box-sizing: border-box;
		min-height: 4rem;
		padding: 0.5rem 0.25rem;
		border: 1px solid var(--theme-line);
		border-radius: var(--radius-xl);
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1.3;
		cursor: pointer;
	}

	.categories a:hover {
		background: var(--theme-soft);
	}

	.categories a:focus-visible {
		outline: 3px solid var(--theme-focus);
	}

	.icon {
		display: inline-flex;
		color: var(--theme-text-muted);
	}

	.buildings,
	.colleges {
		color: var(--theme-accent-text);
	}

	.dorms {
		color: var(--theme-green-text);
	}
</style>

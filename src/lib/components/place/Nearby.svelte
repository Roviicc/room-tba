<script lang="ts">
	import PhotoCard from '#lib/components/ui/PhotoCard.svelte';
	import PhotoRow from '#lib/components/ui/PhotoRow.svelte';
	import { getCampusSpots } from '#lib/functions/campus.remote.js';
	import { nearestSpots, SPOT_ICONS, spotKind } from '#lib/utils/nearby.js';

	/** What stands around a place, itself left out. */
	let { at, self }: { at: { lat: number; lon: number }; self: string } = $props();

	const spots = $derived(
		nearestSpots(
			(await getCampusSpots()).filter((spot) => spot.href !== self),
			at,
			6
		)
	);
</script>

{#if spots.length > 0}
	<PhotoRow title="Nearby">
		{#each spots as spot (spot.href)}
			<PhotoCard
				title={spot.name}
				detail={spot.meters < 60 ? 'Beside it' : spotKind(spot)}
				image={spot.image}
				icon={SPOT_ICONS[spot.kind]}
				href={spot.href}
			/>
		{/each}
	</PhotoRow>
{/if}

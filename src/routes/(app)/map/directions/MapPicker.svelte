<script lang="ts">
	import { onMount } from 'svelte';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { getCampusSpots } from '#lib/functions/campus.remote.js';
	import { getDirectionsStore, getMapStore } from '#lib/utils/context.js';
	import { nameOfPoint } from '#lib/utils/nearby.js';
	import type { Trip } from './trip.svelte.js';

	/**
	 * Choose a spot by moving the map under a fixed pin (PickerPin): on a phone
	 * a finger covers the very place it taps.
	 */
	let { trip }: { trip: Trip } = $props();

	/** Farther than this, naming a place misleads more than it helps. */
	const NEAR_METERS = 80;

	const directions = getDirectionsStore();
	const map = getMapStore();
	const spots = $derived(await getCampusSpots());

	let center = $state<{ lat: number; lon: number } | null>(null);
	onMount(() => {
		const instance = map.getRawInstance();
		if (!instance) return;
		const sync = () => {
			const { lat, lng } = instance.unproject(map.freeCenter());
			center = { lat, lon: lng };
		};
		sync();
		instance.on('move', sync);
		return () => {
			instance.off('move', sync);
		};
	});
	const near = $derived(center ? nameOfPoint(spots, center, NEAR_METERS) : undefined);

	function confirm() {
		const end = directions.picking;
		if (!center || !end) return;
		const point = `${center.lat.toFixed(5)},${center.lon.toFixed(5)}`;
		directions.stopPicking();
		void trip.set(end, { point, name: near ?? 'Dropped pin' });
	}
</script>

<div role="status">
	<h2>{near ?? 'Dropped pin'}</h2>
	<p>{near ? 'Nearest place to the pin' : 'No named place right here'}</p>
</div>
<div class="actions" data-sheet-peek-end>
	<Button onclick={confirm}>
		{#snippet icon()}<DesignIcon name="check" />{/snippet}
		{directions.picking === 'via'
			? 'Stop here'
			: directions.picking === 'from'
				? 'Start here'
				: 'Go here'}
	</Button>
	<Button kind="secondary" onclick={directions.stopPicking}>
		{#snippet icon()}<DesignIcon name="close" />{/snippet}
		Cancel
	</Button>
</div>

<style>
	h2 {
		font-size: 1.25rem;
		font-weight: 700;
		line-height: 1.25;
	}

	p {
		margin-top: 0.125rem;
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	.actions {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}
</style>

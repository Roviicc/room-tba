<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import { type CampusSpot, getCampusSpots } from '#lib/functions/campus.remote.js';
	import { copyTextToClipboard } from '#lib/utils/clipboard.js';
	import { getToast } from '#lib/utils/context.js';
	import { directionsWith, formatSpot, type MapSpot } from '#lib/utils/map/dropped-pin.js';
	import { nameOfPoint } from '#lib/utils/nearby.js';
	import { getTransitMapPath } from '#lib/utils/route/route-links.js';

	/** What pressing and holding an empty spot opens: what you can do there. */
	let { at, spots }: { at: MapSpot; spots?: CampusSpot[] } = $props();

	const toast = getToast();
	const near = $derived(nameOfPoint(spots ?? (await getCampusSpots()), at, 250));
	const label = $derived(near ? `Near ${near}` : 'Dropped pin');
	const coords = $derived(formatSpot(at));

	async function copyCoordinates() {
		try {
			await copyTextToClipboard(coords);
			toast.show(`Copied ${coords}.`, 'success');
		} catch {
			toast.show('Couldn’t copy the coordinates.', 'error');
		}
	}
</script>

<PanelHeader
	title="Dropped pin"
	detail={near ? `Near ${near}. ${coords}` : coords}
	onclose="/map"
/>
<div class="main">
	<Button href={directionsWith('to', at, label)}>
		{#snippet icon()}<DesignIcon name="directions" />{/snippet}
		Directions here
	</Button>
	<Button kind="secondary" href={directionsWith('from', at, label)}>
		{#snippet icon()}<DesignIcon name="flag" />{/snippet}
		From here
	</Button>
</div>
<ul data-sheet-peek-end>
	<Row title="Printable jeep map">
		{#snippet icon()}<DesignIcon name="map-line" size={22} />{/snippet}
		{#snippet trailing()}
			<Button
				kind="soft"
				size="small"
				href={getTransitMapPath({ lat: at.lat, lon: at.lon })}
				target="_blank"
				aria-label="Open printable jeep map"
			>
				Open
			</Button>
		{/snippet}
	</Row>
	<Row title="Something missing here?" detail="Add a place to the map">
		{#snippet icon()}<DesignIcon name="plus" size={22} />{/snippet}
		{#snippet trailing()}
			<Button
				kind="soft"
				size="small"
				aria-label="Add a missing place here"
				href={`/map/add?at=${at.lat},${at.lon}`}
			>
				Add
			</Button>
		{/snippet}
	</Row>
	<Row title="Copy coordinates">
		{#snippet icon()}<DesignIcon name="copy" size={22} />{/snippet}
		{#snippet trailing()}
			<Button kind="soft" size="small" aria-label="Copy coordinates" onclick={copyCoordinates}>
				Copy
			</Button>
		{/snippet}
	</Row>
</ul>

<style>
	.main {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0.5rem;
	}
</style>

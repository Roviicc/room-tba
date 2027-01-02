<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import SegmentedTabs from '#lib/components/ui/SegmentedTabs.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { getMapStore } from '#lib/utils/context.js';

	let { tilted }: { tilted: boolean } = $props();

	const map = getMapStore();
	const STEP = 45;

	function turn(degrees: number) {
		const instance = map.getRawInstance();
		instance?.easeTo({
			bearing: instance.getBearing() + degrees,
			duration: 400
		});
	}
</script>

<section aria-labelledby="map-turn">
	<h3 id="map-turn">Turn</h3>
	<div class="pair">
		<Button kind="secondary" aria-label="Turn left" onclick={() => turn(-STEP)}>
			{#snippet icon()}<DesignIcon name="undo" />{/snippet}
			Left
		</Button>
		<Button kind="secondary" aria-label="Turn right" onclick={() => turn(STEP)}>
			{#snippet icon()}<DesignIcon name="retry" />{/snippet}
			Right
		</Button>
	</div>
	<Button onclick={() => map.resetNorth()}>
		{#snippet icon()}<DesignIcon name="compass" />{/snippet}
		Face north
	</Button>
</section>
<section>
	<h3>Tilt</h3>
	<SegmentedTabs
		label="Tilt"
		tabs={[
			{ id: 'flat', label: 'Flat' },
			{ id: 'tilted', label: 'Tilted' }
		]}
		active={tilted ? 'tilted' : 'flat'}
		onselect={(id) => map.setTilted(id === 'tilted')}
	/>
</section>

<style>
	section {
		display: grid;
		gap: 0.5rem;
	}

	h3 {
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
	}

	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}
</style>

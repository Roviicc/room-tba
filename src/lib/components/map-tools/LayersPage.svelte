<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Switch from '#lib/components/ui/Switch.svelte';
	import { campusTransit } from '#lib/campus.config.js';
	import {
		getLayersStore,
		getMapStore,
		getMapToolsStore,
		getPlannerStore
	} from '#lib/utils/context.js';
	import MapTypePicker from './MapTypePicker.svelte';

	let { tilted }: { tilted: boolean } = $props();

	const layers = getLayersStore();
	const map = getMapStore();
	const mapToolsStore = getMapToolsStore();
	const plannerStore = getPlannerStore();
	const hasClasses = $derived((plannerStore.activePlan?.sections.length ?? 0) > 0);

	function toggleClasses() {
		if (hasClasses) layers.myClasses = !layers.myClasses;
		else mapToolsStore.show('classes');
	}
</script>

<MapTypePicker />
<ul>
	<Switch
		title="3D buildings"
		detail="Tilts the map"
		icon="building"
		checked={tilted}
		onclick={() => map.setTilted(!tilted)}
	/>
	{#if campusTransit.enabled}
		<Switch
			title={campusTransit.label}
			icon="jeepney"
			checked={layers.jeeps}
			onclick={() => (layers.jeeps = !layers.jeeps)}
		/>
	{/if}
	<Switch
		title="My classes"
		detail="Highlights your class buildings"
		icon="class"
		checked={hasClasses && layers.myClasses}
		onclick={toggleClasses}
	/>
	<Switch
		title="Makiling Trail"
		icon="flag"
		checked={layers.trail}
		onclick={() => layers.setTrail(!layers.trail)}
	>
		<div class="trail">
			<Button kind="soft" size="small" href="/map/trail">See the trail and its stops</Button>
		</div>
	</Switch>
</ul>
<div class="pair">
	<Button kind="secondary" onclick={() => mapToolsStore.show('tools')}>
		{#snippet icon()}<DesignIcon name="route" />{/snippet}
		Map tools
	</Button>
	<Button kind="secondary" onclick={() => mapToolsStore.show('pins')}>
		{#snippet icon()}<DesignIcon name="info" />{/snippet}
		Pin key
	</Button>
</div>

<style>
	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}

	.trail {
		display: grid;
		padding-bottom: 0.75rem;
	}
</style>

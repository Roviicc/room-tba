<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import {
		getMapToolsStore,
		getMeasureRouteStore,
		getTravelTimeStore,
		getUserLocation
	} from '#lib/utils/context.js';

	const mapToolsStore = getMapToolsStore();
	const travelTime = getTravelTimeStore();
	const measure = getMeasureRouteStore();
	const userLocation = getUserLocation();

	const tools = [
		{
			title: 'Walking time',
			detail: 'See what you can reach in 5, 10 or 15 minutes',
			icon: 'walk',
			open() {
				travelTime.enable();
				const coords = userLocation.coords;
				if (coords && !travelTime.origin) {
					travelTime.setOrigin(coords[1], coords[0], 'Your location');
				}
				mapToolsStore.show('walking');
			}
		},
		{
			title: 'Measure a route',
			detail: 'Add up the distance and time between points',
			icon: 'ruler',
			open() {
				measure.enable();
				mapToolsStore.show('measure');
			}
		},
		{
			title: 'Turn and tilt',
			detail: 'Use buttons to move the map’s view',
			icon: 'compass',
			open: () => mapToolsStore.show('camera')
		}
	];
</script>

<ul>
	{#each tools as tool (tool.title)}
		<Row title={tool.title} detail={tool.detail}>
			{#snippet icon()}<DesignIcon name={tool.icon} size={22} />{/snippet}
			{#snippet trailing()}
				<Button kind="soft" size="small" aria-label={`Open ${tool.title}`} onclick={tool.open}>
					Open
				</Button>
			{/snippet}
		</Row>
	{/each}
</ul>

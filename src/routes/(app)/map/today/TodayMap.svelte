<script lang="ts">
	import Footprints from '@lucide/svelte/icons/footprints';
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import { MediaQuery } from 'svelte/reactivity';
	import MapAttribution from '#lib/components/MapAttribution.svelte';
	import { getMapStore } from '#lib/utils/context.js';
	import { getWalkingRoute } from '#lib/functions/directions.remote.js';

	let {
		destination,
		fromRoom
	}: {
		destination?: { id: number; lat: number | null; lon: number | null; code: string };
		fromRoom?: number;
	} = $props();
	const map = getMapStore();
	const instance = $derived(map.getRawInstance());
	const reduced = new MediaQuery('(prefers-reduced-motion: reduce)');
	const trip = $derived(
		fromRoom &&
			destination &&
			fromRoom !== destination.id &&
			destination.lat != null &&
			destination.lon != null
			? getWalkingRoute({
					from: { type: 'room', id: fromRoom },
					to: { type: 'room', id: destination.id }
				}).current
			: undefined
	);
	const walk = $derived(
		trip?.plan.status === 'ok' && trip.plan.route.coordinates.length > 1 ? trip.plan.route : null
	);
	let panel: HTMLElement;

	// The underlying map occupies the whole app. Fit the walk inside the exposed area.
	$effect(() => {
		const view = instance;
		const room = destination;
		if (!view || room?.lat == null || room.lon == null) return;
		const line = walk?.coordinates;
		const points = line ?? [[room.lon, room.lat]];
		const duration = reduced.current ? 0 : 350;
		const fit = () => {
			const box = panel.getBoundingClientRect();
			if (box.width < 150 || box.height < 180) return;
			const canvas = view.getContainer().getBoundingClientRect();
			const lons = points.map(([x]) => x);
			const lats = points.map(([, y]) => y);
			view.fitBounds(
				[
					[Math.min(...lons), Math.min(...lats)],
					[Math.max(...lons), Math.max(...lats)]
				],
				{
					maxZoom: 18,
					duration,
					padding: {
						top: box.top - canvas.top + 52,
						bottom: canvas.bottom - box.bottom + 80,
						left: box.left - canvas.left + 52,
						right: canvas.right - box.right + 52
					}
				}
			);
		};
		const observer = new ResizeObserver(fit);
		observer.observe(panel);
		return () => observer.disconnect();
	});

	$effect(() => {
		const view = instance;
		const coordinates = walk?.coordinates;
		if (!view || !coordinates) return;
		const source = 'today-walk';
		const draw = () => {
			if (view.getSource(source)) return;
			view.addSource(source, {
				type: 'geojson',
				data: {
					type: 'FeatureCollection',
					features: [
						{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } },
						{
							type: 'Feature',
							properties: { end: false },
							geometry: { type: 'Point', coordinates: coordinates[0] }
						},
						{
							type: 'Feature',
							properties: { end: true },
							geometry: { type: 'Point', coordinates: coordinates[coordinates.length - 1] }
						}
					]
				}
			});
			for (const [id, color, width] of [
				['border', '#ffffff', 10],
				['line', '#2563eb', 5]
			] as const) {
				view.addLayer({
					id: source + id,
					type: 'line',
					source,
					filter: ['==', '$type', 'LineString'],
					layout: { 'line-cap': 'round', 'line-join': 'round' },
					paint: { 'line-color': color, 'line-width': width }
				});
			}
			view.addLayer({
				id: `${source}stops`,
				type: 'circle',
				source,
				filter: ['==', '$type', 'Point'],
				paint: {
					'circle-radius': 7,
					'circle-stroke-width': 3,
					'circle-stroke-color': '#ffffff',
					'circle-color': ['case', ['get', 'end'], '#801919', '#2563eb']
				}
			});
		};
		if (view.isStyleLoaded()) draw();
		view.on('style.load', draw);
		view.once('idle', draw);
		return () => {
			view.off('style.load', draw);
			view.off('idle', draw);
			for (const id of ['stops', 'line', 'border']) {
				if (view.getLayer(source + id)) view.removeLayer(source + id);
			}
			if (view.getSource(source)) view.removeSource(source);
		};
	});
</script>

<aside bind:this={panel} aria-label="Campus map">
	{#if walk}
		<div
			class="schedule-card absolute top-1/3 right-4 flex items-center gap-1 px-3 py-2 text-sm font-semibold"
		>
			<Footprints size={18} aria-hidden="true" />
			{Math.ceil(walk.seconds / 60)} min walk
		</div>
	{/if}
	<div class="schedule-card zoom pointer-events-auto">
		<button type="button" aria-label="Zoom in" onclick={() => instance?.zoomIn()}
			><Plus size={20} /></button
		>
		<button type="button" aria-label="Zoom out" onclick={() => instance?.zoomOut()}
			><Minus size={20} /></button
		>
	</div>
	<MapAttribution />
</aside>

<style>
	aside {
		position: relative;
		margin-block: 1rem 2rem;
		border-radius: 1.5rem;
		box-shadow: 0 0 0 100vmax var(--schedule-bg);
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		align-items: end;
		gap: 0.75rem;
		padding: 1rem;
		min-width: 0;
	}
	.zoom {
		padding-inline: 0.25rem;
	}
	.zoom button {
		display: grid;
		width: 2.25rem;
		height: 2.5rem;
		place-items: center;
	}
	.zoom button + button {
		border-top: 1px solid var(--theme-border, #e8e4e3);
	}
	aside :global(.map-attribution__credits) {
		white-space: normal;
		display: block;
	}
	aside :global(.map-attribution) {
		background: rgb(255 255 255 / 80%);
		border-radius: 0.5rem;
	}
</style>

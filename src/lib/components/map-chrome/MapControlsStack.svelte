<script lang="ts">
	import LocateFixed from '@lucide/svelte/icons/locate-fixed';
	import Navigation2 from '@lucide/svelte/icons/navigation-2';
	import type { MapLibreEvent } from 'maplibre-gl';
	import { MediaQuery } from 'svelte/reactivity';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import { CAMPUS_DEFAULT_CAMERA } from '#lib/constants/map/terrain.js';
	import {
		getLayersStore,
		getMapStore,
		getMapToolsStore,
		getMapTypeStore,
		getUserLocation
	} from '#lib/utils/context.js';

	const map = getMapStore();
	const userLocation = getUserLocation();
	const layers = getLayersStore();
	const mapType = getMapTypeStore();
	const mapToolsStore = getMapToolsStore();
	let { tilted }: { tilted: boolean } = $props();
	const anyLayerOn = $derived(
		tilted || mapType.type === 'satellite' || layers.myClasses || layers.jeeps || layers.trail
	);
	/** Null until the map reports its camera. */
	let bearing = $state<number | null>(null);

	/** Touch screens zoom with a pinch; +/- buttons are a mouse affordance. */
	const touch = new MediaQuery('(pointer: coarse)');

	const followMode = $derived(userLocation.followMode);
	const locateLabel = $derived(
		followMode === 'heading'
			? 'Following your heading. Show north up'
			: followMode === 'follow'
				? userLocation.heading !== null
					? 'Following your location. Follow your heading'
					: 'Following your location'
				: 'My location'
	);
	/** Only while the map is turned, so a twist can be undone with one tap. A
	 * degree of drift still counts as home. */
	const turned = $derived(
		bearing !== null &&
			Math.abs(((((bearing - CAMPUS_DEFAULT_CAMERA.bearing + 180) % 360) + 360) % 360) - 180) > 1
	);

	$effect(() => {
		const mapInstance = map.getRawInstance();
		if (!mapInstance) return;
		const sync = () => (bearing = mapInstance.getBearing());
		// A hand on the map ends following. Its own moves have no originalEvent.
		const stopFollowing = (event: MapLibreEvent<unknown>) => {
			if (event.originalEvent) userLocation.followMode = 'off';
		};
		sync();
		mapInstance.on('rotate', sync);
		mapInstance.on('dragstart', stopFollowing);
		mapInstance.on('rotatestart', stopFollowing);
		return () => {
			mapInstance.off('rotate', sync);
			mapInstance.off('dragstart', stopFollowing);
			mapInstance.off('rotatestart', stopFollowing);
		};
	});

	function zoomBy(delta: number) {
		const mapInstance = map.getRawInstance();
		if (!mapInstance) return;
		mapInstance.easeTo({ zoom: mapInstance.getZoom() + delta, duration: 200 });
	}
</script>

<div class="map-controls-stack" aria-label="Map controls">
	<button
		type="button"
		class="map-ctrl map-ctrl--layers"
		class:map-ctrl--on={anyLayerOn}
		aria-label="Layers"
		title="Layers"
		aria-haspopup="dialog"
		aria-expanded={mapToolsStore.open && mapToolsStore.page !== 'more'}
		onclick={() => mapToolsStore.toggle('layers')}
	>
		<DesignIcon name="layers" size={22} />
	</button>
	{#if turned}
		<button
			type="button"
			class="map-ctrl map-ctrl--compass"
			aria-label="Face north"
			title="Face north"
			onclick={() => map.resetNorth()}
		>
			<svg
				class="map-ctrl__compass-img"
				style:transform="rotate({-(bearing ?? 0)}deg)"
				viewBox="0 0 44 44"
				width="44"
				height="44"
				aria-hidden="true"
			>
				<path class="north" d="M22 8L27 22H17Z" />
				<path class="south" d="M22 36L17 22H27Z" />
			</svg>
		</button>
	{/if}
	<button
		type="button"
		class="map-ctrl"
		class:map-ctrl--following={followMode !== 'off'}
		aria-label={locateLabel}
		title={locateLabel}
		aria-pressed={followMode !== 'off'}
		onclick={() => userLocation.cycleFollow(map)}
	>
		{#if followMode === 'heading'}
			<Navigation2 size={22} aria-hidden="true" fill="currentColor" />
		{:else if followMode === 'follow' && userLocation.coords}
			<LocateFixed size={22} aria-hidden="true" />
		{:else}
			<DesignIcon name="locate" size={22} />
		{/if}
	</button>
	{#if !touch.current}
		<div class="map-ctrl-zoom" role="group" aria-label="Zoom">
			<button type="button" class="map-ctrl" aria-label="Zoom in" onclick={() => zoomBy(1)}>
				<DesignIcon name="plus" size={22} />
			</button>
			<button type="button" class="map-ctrl" aria-label="Zoom out" onclick={() => zoomBy(-1)}>
				<DesignIcon name="minus" size={22} />
			</button>
		</div>
	{/if}
</div>

<style>
	.map-controls-stack,
	.map-ctrl-zoom {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.map-controls-stack {
		pointer-events: auto;
	}

	.map-ctrl {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: var(--radius-full);
		background: var(--theme-surface);
		color: var(--theme-text);
		box-shadow: var(--shadow-control);
		cursor: pointer;
	}

	.map-ctrl:hover {
		background: var(--theme-soft);
	}

	.map-ctrl--on,
	.map-ctrl--on:hover {
		background: var(--theme-accent-fill);
		color: #fff;
	}

	.map-ctrl:focus-visible {
		outline: 3px solid var(--theme-focus);
	}

	/* Following: the button turns the blue of the location dot, the way
     Google Maps marks an active locate. */
	.map-ctrl--following {
		color: var(--theme-you);
	}

	.map-ctrl--compass {
		animation: map-ctrl-compass-in var(--motion-duration-fast, 150ms) ease-out;
	}

	.map-ctrl__compass-img {
		transition: transform 80ms linear;
	}

	.north {
		fill: var(--theme-accent-text);
	}

	.south {
		fill: var(--theme-line-strong);
	}

	@keyframes map-ctrl-compass-in {
		from {
			opacity: 0;
			transform: scale(0.8);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.map-ctrl--compass {
			animation: none;
		}

		.map-ctrl__compass-img {
			transition: none;
		}
	}
</style>

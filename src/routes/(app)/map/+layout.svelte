<script lang="ts">
	import type { Snippet } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import AnnouncementBar from '#lib/components/AnnouncementBar.svelte';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import MapAttribution from '#lib/components/map-chrome/MapAttribution.svelte';
	import MapControlsStack from '#lib/components/map-chrome/MapControlsStack.svelte';
	import MobileBottomNav from '#lib/components/map-chrome/MobileBottomNav.svelte';
	import MapHome from '#lib/components/map-chrome/MapHome.svelte';
	import MapToolsPanel from '#lib/components/map-tools/MapToolsPanel.svelte';
	import Search from '#lib/components/new/Search.svelte';
	import {
		getDirectionsStore,
		getEscapeActions,
		getMapStore,
		getMapToolsStore,
		getSheetStore
	} from '#lib/utils/context.js';
	import { isMap2DPitch } from '#lib/constants/map/dimension.js';
	import { activeMapFilter, mapView } from '#lib/utils/map/map-filters.js';
	import ContributionReward from './ContributionReward.svelte';
	import UIMap from './Map.svelte';
	import MapEditBar from './MapEditBar.svelte';

	const { children }: { children: Snippet } = $props();

	const escapeActionStack = getEscapeActions();
	const sheet = getSheetStore();
	const map = getMapStore();
	const directions = getDirectionsStore();
	const mapToolsStore = getMapToolsStore();

	let pitch = $state(0);
	$effect(() => {
		const instance = map.getRawInstance();
		if (!instance) return;
		const sync = () => (pitch = instance.getPitch());
		sync();
		instance.on('pitch', sync);
		return () => {
			instance.off('pitch', sync);
		};
	});
	const tilted = $derived(!isMap2DPitch(pitch));
	const view = $derived(mapView(page.route.id));
	let stripHeight = $state(0);
	let homeHeight = $state(0);

	function handleMapKeydown(event: KeyboardEvent & { currentTarget: EventTarget & Window }) {
		if (event.key !== 'Escape') return;
		if (escapeActionStack.hasAction()) {
			escapeActionStack.trigger();
		} else if (view !== 'home') {
			goto(resolve('map'));
		}
	}

	// Nothing beside the map any more: its middle is the middle again.
	afterNavigate(({ from }) => {
		// Back from a place leads to the list it was chosen from.
		if (view === 'list') {
			const label = activeMapFilter()?.label ?? 'the list';
			sheet.origin = { label, href: page.url.pathname + page.url.search };
		} else if (view !== 'place') {
			sheet.origin = null;
		}
		if (from && view === 'home') map.clearPadding();
	});
</script>

<svelte:window onkeydown={handleMapKeydown} />
<main style:--strip="{stripHeight}px">
	<div class="strip" bind:offsetHeight={stripHeight}><AnnouncementBar /></div>
	<div
		class="stage"
		class:at-place={view === 'place'}
		class:map-in-use={directions.navigating || directions.onMap}
		class:panel-open={mapToolsStore.open}
		class:tool-on={mapToolsStore.open && ['walking', 'measure'].includes(mapToolsStore.page)}
		class:no-search={view !== 'home' && view !== 'list'}
		class:sheet-open={view !== 'home' && view !== 'screen'}
		style:--home-height="{view === 'home' ? homeHeight : 0}px"
		style:--sheet-top={sheet.top > 0 ? `${sheet.top}px` : undefined}
	>
		<UIMap />
		{#if view === 'screen'}
			<div class="page">{@render children()}</div>
		{:else if view === 'model'}
			<Search />
			{@render children()}
		{:else}
			<Search />
			{#if view === 'place'}
				{@const back = sheet.parent ?? sheet.origin}
				<a
					class="back"
					href={back?.href ?? '/map'}
					aria-label={back ? `Back to ${back.label}` : 'Back to the map'}
				>
					<DesignIcon name="back" size={22} />
				</a>
			{/if}
			<div class="controls"><MapControlsStack {tilted} /></div>
			<div class="credits"><MapAttribution /></div>
			{#if view === 'home'}
				<div class="home"><MapHome bind:height={homeHeight} /></div>
			{/if}
			{@render children()}
			<MapToolsPanel {tilted} />
		{/if}
		<MapEditBar />
		<ContributionReward />
		<div class="bottom-nav"><MobileBottomNav /></div>
	</div>
</main>

<style>
	main {
		--map-top: calc(var(--desktop-top-bar-height) + var(--strip, 0px));
		--search-block: 3.75rem;
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
		background: var(--theme-page);
		color: var(--theme-text);
	}

	.strip:not(:empty) {
		flex: none;
	}

	.stage {
		position: relative;
		flex: 1;
		min-height: 0;
		overflow: hidden;
	}

	.page {
		position: absolute;
		inset: 0 0 var(--mobile-bottom-nav-height);
		z-index: 20;
		display: flex;
		flex-direction: column;
		box-sizing: border-box;
		min-height: 0;
		padding: 0.75rem;
		background: var(--theme-surface);
	}

	/* The map is showing one thing only. */
	.tool-on :global(.filters) {
		display: none;
	}

	.controls,
	.credits,
	.back,
	.home {
		position: absolute;
		z-index: 15;
	}

	.controls {
		right: 0.75rem;
		bottom: calc(var(--mobile-bottom-nav-height) + 0.75rem);
	}

	.back {
		top: 1rem;
		left: 1rem;
		display: none;
		align-items: center;
		justify-content: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: var(--radius-full);
		background: var(--theme-surface);
		box-shadow: var(--shadow-control);
	}

	.back:focus-visible {
		outline: 3px solid var(--theme-focus);
	}

	.credits {
		bottom: calc(var(--mobile-bottom-nav-height) + 0.25rem);
		left: 0.5rem;
		max-width: calc(100% - 4.5rem);
	}

	.home {
		right: 0.75rem;
		bottom: calc(var(--mobile-bottom-nav-height) + 0.75rem);
		left: 0.75rem;
	}

	.home:not(:has(:global(.map-card > *))) {
		pointer-events: none;
	}

	.bottom-nav {
		position: absolute;
		right: 0;
		bottom: 0;
		left: 0;
		z-index: 30;
		/* Chromium leaves out the part of the map a solid bar covers, and takes it
		   off the top instead of the bottom. */
		opacity: 0.999;
	}

	@media (max-width: 47.99rem) and (min-height: 500.02px),
		(max-width: 47.99rem) and (orientation: portrait) {
		/* A page has Back and its own close. */
		.no-search :global(.search) {
			display: none;
		}

		.at-place .back {
			display: inline-flex;
		}

		/* One thing at a time on a phone: the panel, and the map above it. */
		.panel-open :is(.home, .controls),
		.panel-open :global(.search) {
			visibility: hidden;
		}

		/* The strip above an open sheet is for looking at the map. */
		.sheet-open .controls {
			visibility: hidden;
		}

		/* A place keeps Layers, across from Back. */
		.at-place .controls {
			top: 1rem;
			right: 1rem;
			bottom: auto;
			visibility: visible;
		}

		.at-place .controls :global(.map-ctrl:not(.map-ctrl--layers)),
		.at-place .controls :global(.map-ctrl-zoom) {
			display: none;
		}

		.map-in-use .controls {
			top: calc(var(--sheet-top, 60dvh) - 0.75rem);
			bottom: auto;
			visibility: visible;
			translate: 0 -100%;
		}

		.sheet-open .credits {
			bottom: calc(100dvh - var(--sheet-top, 55dvh));
		}

		/* The card on the idle map lifts what stands at the bottom. */
		.stage:has(:global(.map-card > *)) .credits {
			bottom: calc(var(--mobile-bottom-nav-height) + var(--home-height, 0px) + 1rem);
			max-width: calc(100% - 1rem);
		}

		.stage:has(:global(.map-card > *)) .controls {
			bottom: calc(var(--mobile-bottom-nav-height) + var(--home-height, 0px) + 2.75rem);
		}
	}

	@media (min-width: 48rem) {
		.controls {
			right: var(--map-edge);
			bottom: calc(var(--mobile-bottom-nav-height) + 1.25rem);
		}

		.credits {
			left: 1rem;
		}

		.home {
			top: calc(var(--map-edge) + var(--search-block));
			right: auto;
			bottom: auto;
			left: var(--map-edge);
			width: var(--map-search-width);
		}
	}

	@media (min-width: 64rem) {
		main {
			/* The search field sits in the top bar. */
			--search-block: 0rem;
		}

		.controls {
			bottom: 2.375rem;
		}

		.credits {
			right: 0;
			bottom: 0;
			left: auto;
		}

		.bottom-nav {
			display: none;
		}
	}
</style>

<script lang="ts">
	import Info from '@lucide/svelte/icons/info';
	import { getMapTypeStore } from '#lib/utils/context.js';

	const mapType = getMapTypeStore();
	const satellite = $derived(mapType.type === 'satellite');
	let expanded = $state(false);

	const OSM = 'https://www.openstreetmap.org/copyright';
	const OPENFREEMAP = 'https://openfreemap.org/';
	const MAPTILER = 'https://www.maptiler.com/copyright/';
</script>

<div class="map-attribution" role="region" aria-label="Map attribution">
	<!-- Required credits visible without a click. -->
	<p class="map-attribution__credits">
		<span>MapLibre</span>
		<span aria-hidden="true">|</span>
		<span>© Room TBA</span>
		<span aria-hidden="true">|</span>
		<a href={OSM} target="_blank" rel="noopener noreferrer"
			><span class="desktop-credit">Map data&nbsp;</span>© OpenStreetMap<span class="desktop-credit"
				>&nbsp;contributors</span
			></a
		>
		<span aria-hidden="true">/</span>
		<a href={OPENFREEMAP} target="_blank" rel="noopener noreferrer">© OpenFreeMap</a>
		{#if satellite}
			<span aria-hidden="true">/</span>
			<a href={MAPTILER} target="_blank" rel="noopener noreferrer">© MapTiler</a>
		{/if}
	</p>
	<button
		type="button"
		class="map-attribution__toggle"
		class:map-attribution__toggle--active={expanded}
		aria-expanded={expanded}
		aria-controls="map-attribution-details"
		aria-label="More map data credits"
		onclick={() => (expanded = !expanded)}
	>
		<Info size={14} aria-hidden="true" />
	</button>
	{#if expanded}
		<div id="map-attribution-details" class="attrib-body">
			<a href={OSM} target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
			<a href={OPENFREEMAP} target="_blank" rel="noopener noreferrer">© OpenFreeMap</a>
			<a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer"
				>© OpenMapTiles</a
			>
			<a href="/faq">Campus data license</a>
		</div>
	{/if}
</div>

<style>
	.map-attribution {
		position: relative;
		z-index: 1;
		display: inline-flex;
		flex-wrap: nowrap;
		align-items: center;
		gap: 0.25rem;
		flex: 0 0 auto;
		max-width: 100%;
		margin: 0;
		padding: 0.2rem 0.4rem;
		border: none;
		border-radius: 0;
		box-shadow: none;
		backdrop-filter: none;
		-webkit-backdrop-filter: none;
		pointer-events: auto;
		isolation: isolate;
	}

	.map-attribution__credits {
		display: inline-flex;
		flex: 1 1 auto;
		align-items: center;
		gap: 0.25rem;
		min-width: 0;
		margin: 0;
		color: var(--theme-text, #111);
		font-family: Figtree, system-ui, sans-serif;
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1.3;
		text-shadow:
			0 0 3px var(--theme-surface),
			0 0 5px var(--theme-surface);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.map-attribution__credits a {
		color: inherit;
		text-decoration: none;
	}

	.map-attribution__credits a:hover,
	.map-attribution__credits a:focus-visible {
		color: var(--theme-accent-text, hsl(5, 53%, 32%));
		text-decoration: underline;
	}

	.attrib-body {
		position: absolute;
		bottom: calc(100% + 0.375rem);
		right: 0;
		left: auto;
		z-index: 1;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		gap: 0.125rem;
		width: min(16rem, calc(100vw - 1.5rem));
		padding: 0.375rem 0.5rem;
		border: none;
		border-radius: 0.5rem;
		background-color: var(--theme-surface, #fff);
		background-clip: padding-box;
		font-size: 0.6875rem;
		line-height: 1.35;
		box-shadow: var(--shadow-results, 0 2px 6px rgb(36 37 46 / 0.2));
	}

	.map-attribution__toggle {
		all: unset;
		box-sizing: border-box;
		display: inline-flex;
		flex: 0 0 auto;
		align-items: center;
		justify-content: center;
		width: 1.125rem;
		height: 1.125rem;
		min-width: 1.125rem;
		min-height: 1.125rem;
		color: var(--theme-text-2, #5c5c5c);
		cursor: pointer;
		border-radius: 999px;
	}

	.map-attribution__toggle:hover,
	.map-attribution__toggle:focus-visible,
	.map-attribution__toggle--active {
		color: var(--theme-accent-text, #8d1437);
	}

	.map-attribution__toggle:focus-visible {
		outline: 2px solid var(--theme-accent-text, #8d1437);
		outline-offset: 1px;
	}

	.attrib-body a {
		color: var(--theme-text, hsl(0, 0%, 25%));
		text-decoration: none;
	}

	.attrib-body a:hover,
	.attrib-body a:focus-visible {
		text-decoration: underline;
	}

	@media (max-width: 63.99rem) {
		.map-attribution {
			padding: 0;
			gap: 0;
			background: transparent;
		}
		.map-attribution__credits {
			flex-wrap: wrap;
			white-space: normal;
			gap: 0.125rem;
		}
		.map-attribution__credits > span:first-child,
		.map-attribution__credits > span:nth-child(2),
		.desktop-credit {
			display: none;
		}
		.map-attribution__credits a,
		.map-attribution__toggle,
		.attrib-body a {
			display: inline-flex;
			align-items: center;
			justify-content: center;
			min-width: 2.75rem;
			min-height: 2.75rem;
		}
		/* Its 44px target overlaps the line's end, so the credits fit one row. */
		.map-attribution__toggle {
			margin-left: -0.75rem;
		}
		.attrib-body {
			left: 0;
			right: auto;
		}
	}
</style>

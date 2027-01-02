<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import { getLayersStore, getMapToolsStore, getSheetStore } from '#lib/utils/context.js';
	import { pageScrollTarget, scrollEdges, wheelToHorizontal } from '#lib/utils/h-scroll.js';
	import { activeMapFilter, MAP_FILTERS } from '#lib/utils/map/map-filters.js';

	const sheet = getSheetStore();
	const mapToolsStore = getMapToolsStore();
	const active = $derived(activeMapFilter());

	const layers = getLayersStore();
	/** Drawn on the map for as long as they stay on, each with its way back. */
	const layersOn = $derived([
		...(layers.jeeps
			? [{ label: 'Jeep routes', icon: 'jeepney', off: () => (layers.jeeps = false) }]
			: []),
		...(layers.myClasses
			? [{ label: 'My classes', icon: 'class', off: () => (layers.myClasses = false) }]
			: [])
	]);

	let scroller = $state<HTMLDivElement | null>(null);
	let canScrollMore = $state(false);
	let canScrollBack = $state(false);

	/** Visible width of the chip cut off at the left edge (0 if none). */
	let leftCutPx = $state(0);

	function syncScrollMore() {
		const el = scroller;
		if (!el) {
			canScrollMore = false;
			canScrollBack = false;
			return;
		}
		const edges = scrollEdges(el);
		canScrollMore = edges.more;
		canScrollBack = edges.back;
		// Fade out exactly the chip cut off on the left, so no sliver of it
		// shows (at the end of a short row it can stick out past a fixed fade).
		const cut = ([...el.children] as HTMLElement[]).find(
			(c) => c.offsetLeft < el.scrollLeft && c.offsetLeft + c.offsetWidth > el.scrollLeft
		);
		leftCutPx = cut ? cut.offsetLeft + cut.offsetWidth - el.scrollLeft : 0;
	}

	$effect(() => {
		const el = scroller;
		if (!el) return;
		void [active, layersOn];
		syncScrollMore();
		const ro = new ResizeObserver(syncScrollMore);
		ro.observe(el);
		el.addEventListener('scroll', syncScrollMore, { passive: true });
		return () => {
			ro.disconnect();
			el.removeEventListener('scroll', syncScrollMore);
		};
	});

	/** Width of the faded edge (matches --fade-start / --fade-end). */
	const EDGE_PX = 24;

	/**
	 * Page by whole chips: forward brings the first chip cut off on the right
	 * to just inside the left fade; back brings the chip cut off on the left
	 * to just inside the right fade. A fixed pixel step used to stop mid-chip,
	 * leaving a sliver ("s" of "Dorms") beside the arrow.
	 */
	function scrollChips(direction: 1 | -1 = 1) {
		const el = scroller;
		if (!el) return;
		const target = pageScrollTarget(el, [...el.children] as HTMLElement[], direction, EDGE_PX);
		el.scrollTo({ left: target, behavior: 'smooth' });
	}

	/** Trackpads / mice scroll vertically by default; convert to pan-x here. */
	function onWheel(event: WheelEvent) {
		const el = scroller;
		if (el && wheelToHorizontal(el, event)) syncScrollMore();
	}
</script>

<div class="map-filter-chips" role="toolbar" aria-label="Map pin filters">
	{#if canScrollBack}
		<button
			type="button"
			class="map-filter-chips__more"
			aria-label="Show previous filters"
			onclick={() => scrollChips(-1)}
		>
			<ChevronLeft size={14} aria-hidden="true" />
		</button>
	{/if}
	<div
		bind:this={scroller}
		class="map-filter-chips__scroll"
		class:map-filter-chips__scroll--fade-start={canScrollBack}
		class:map-filter-chips__scroll--fade-end={canScrollMore}
		style:--fade-clear={canScrollBack ? `${Math.max(14, leftCutPx)}px` : null}
		onwheel={onWheel}
	>
		{#if active && active.id !== 'explore'}
			<button
				type="button"
				class="map-filter-chips__chip map-filter-chips__chip--active"
				onclick={sheet.expand}
			>
				<DesignIcon name={active.icon} size={18} />
				{active.label}
			</button>
			<a class="map-filter-chips__chip" href="/map">
				<span class="map-filter-chips__icon"><DesignIcon name="close" size={18} /></span>
				Clear
			</a>
		{:else if layersOn.length > 0 && !active}
			{#each layersOn as layer (layer.label)}
				<button
					type="button"
					class="map-filter-chips__chip map-filter-chips__chip--active"
					onclick={() => mapToolsStore.show('layers')}
				>
					<DesignIcon name={layer.icon} size={18} />
					{layer.label}
				</button>
			{/each}
			<button
				type="button"
				class="map-filter-chips__chip"
				onclick={() => layersOn.forEach((layer) => layer.off())}
			>
				<span class="map-filter-chips__icon"><DesignIcon name="close" size={18} /></span>
				{layersOn.length > 1 ? 'Clear all' : 'Clear'}
			</button>
		{:else}
			{#each MAP_FILTERS as chip (chip.id)}
				<a
					class="map-filter-chips__chip"
					class:map-filter-chips__chip--active={active?.id === chip.id}
					aria-current={active?.id === chip.id ? 'page' : undefined}
					href={chip.path}
				>
					<span class="map-filter-chips__icon"><DesignIcon name={chip.icon} size={18} /></span>
					{chip.label}
				</a>
			{/each}
			<button
				type="button"
				class="map-filter-chips__chip"
				class:map-filter-chips__chip--active={mapToolsStore.open && mapToolsStore.page === 'more'}
				data-more-filters
				aria-haspopup="dialog"
				aria-expanded={mapToolsStore.open && mapToolsStore.page === 'more'}
				onclick={() => mapToolsStore.toggle('more')}
			>
				<span class="map-filter-chips__icon"><DesignIcon name="more" size={18} /></span>
				More
			</button>
		{/if}
	</div>
	{#if canScrollMore}
		<button
			type="button"
			class="map-filter-chips__more"
			aria-label="Show more filters"
			onclick={() => scrollChips(1)}
		>
			<ChevronRight size={14} aria-hidden="true" />
		</button>
	{/if}
</div>

<style>
	.map-filter-chips {
		pointer-events: auto;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
		max-width: 100%;
	}

	.map-filter-chips__scroll {
		/* Chips measure offsetLeft against the scroller (see scrollChips). */
		position: relative;
		display: flex;
		flex: 1 1 auto;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		touch-action: pan-x;
		scrollbar-width: none;
		/* Swipes settle on a chip edge, clear of the faded margin. */
		scroll-snap-type: x proximity;
		scroll-padding-inline: 1.5rem;
		/* overflow-x clips the other axis too: pad (and pull back) so the chip
       shadows are not shaved off at the top, bottom and ends. */
		padding: 0.75rem;
		margin: -0.75rem;
	}

	/* Tablets run the row to the screen's edge; nothing to pull back there. */
	@media (min-width: 48rem) and (max-width: 63.99rem) {
		.map-filter-chips__scroll {
			margin-right: 0;
		}
	}

	.map-filter-chips__chip {
		scroll-snap-align: start;
	}

	.map-filter-chips__scroll::-webkit-scrollbar {
		display: none;
	}

	.map-filter-chips__scroll--fade-start,
	.map-filter-chips__scroll--fade-end {
		--fade-start: 0px;
		--fade-end: 0px;
		/* Fully clear for most of the edge, then a short ramp: a chip scrolled
       half past the arrow disappears instead of showing a sliver. */
		mask-image: linear-gradient(
			to right,
			transparent 0,
			transparent var(--fade-clear, calc(var(--fade-start) * 0.6)),
			#000 calc(var(--fade-clear, calc(var(--fade-start) * 0.6)) + 0.625rem),
			#000 calc(100% - var(--fade-end)),
			transparent calc(100% - var(--fade-end) * 0.6),
			transparent 100%
		);
	}

	.map-filter-chips__scroll--fade-start {
		--fade-start: 1.5rem;
	}

	.map-filter-chips__scroll--fade-end {
		--fade-end: 1.5rem;
	}

	.map-filter-chips__chip,
	.map-filter-chips__more {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		gap: 0.375rem;
		height: 2.75rem;
		border-radius: var(--radius-full);
		background: var(--theme-surface);
		color: var(--theme-text);
		box-shadow: var(--shadow-control);
		cursor: pointer;
	}

	.map-filter-chips__chip {
		padding: 0 0.875rem;
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
		white-space: nowrap;
	}

	.map-filter-chips__more {
		width: 2.75rem;
	}

	.map-filter-chips__chip:hover,
	.map-filter-chips__more:hover {
		background: var(--theme-soft);
	}

	.map-filter-chips__chip--active,
	.map-filter-chips__chip--active:hover {
		background: var(--theme-accent-fill);
		color: #fff;
	}

	.map-filter-chips__chip:focus-visible,
	.map-filter-chips__more:focus-visible {
		outline: 3px solid var(--theme-focus);
	}

	.map-filter-chips__icon {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		width: 1.125rem;
		height: 1.125rem;
		color: var(--theme-accent-text);
	}

	/* A mouse needs the arrows; touch swipes the row off the edge. */
	@media (hover: none) {
		.map-filter-chips__more {
			display: none;
		}

		.map-filter-chips__scroll {
			mask-image: none;
		}
	}

	.map-filter-chips__chip--active .map-filter-chips__icon {
		color: inherit;
	}
</style>

<script lang="ts">
	import { type ComponentProps, untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { afterNavigate, goto } from '$app/navigation';
	import { page as route } from '$app/state';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import EntitySkeleton from '#lib/components/EntitySkeleton.svelte';
	import HotlineList from '#lib/components/HotlineList.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';
	import type { MapPanelPage } from '#lib/stores/new/map/map-stores.svelte.js';
	import {
		getContributeStore,
		getMapToolsStore,
		getMeasureRouteStore,
		getTravelTimeStore
	} from '#lib/utils/context.js';
	import { mapView } from '#lib/utils/map/map-filters.js';
	import HelpPage from '#lib/components/contribute/HelpPage.svelte';
	import SuggestionsPage from '#lib/components/contribute/SuggestionsPage.svelte';
	import SuggestPage from '#lib/components/contribute/SuggestPage.svelte';
	import CameraPage from './CameraPage.svelte';
	import GroupPage from './GroupPage.svelte';
	import LayersPage from './LayersPage.svelte';
	import MeasurePage from './MeasurePage.svelte';
	import MorePage from './MorePage.svelte';
	import PinKeyPage from './PinKeyPage.svelte';
	import PlacePicker from './PlacePicker.svelte';
	import ToolsPage from './ToolsPage.svelte';
	import WalkingPage from './WalkingPage.svelte';

	/**
	 * The one floating panel the Layers button shares with the filter row's More:
	 * a bottom sheet on phones, a card beside what opened it on wider screens.
	 * The map stays in use behind it, so it is not modal.
	 */
	let { tilted }: { tilted: boolean } = $props();

	const mapToolsStore = getMapToolsStore();
	const contributeStore = getContributeStore();
	const travelTime = getTravelTimeStore();
	const measure = getMeasureRouteStore();
	const phone = new MediaQuery('max-width: 47.99rem');
	const mouse = new MediaQuery('(hover: hover)');

	const titles: Record<MapPanelPage, string> = {
		layers: 'Layers',
		pins: 'What pins mean',
		tools: 'Map tools',
		camera: 'Turn and tilt',
		classes: 'My classes',
		more: 'Show on the map',
		walking: 'Walking time',
		measure: 'Measure a route',
		hotlines: 'Emergency hotlines',
		contribute: 'Help improve the map',
		fix: 'Fix a place',
		'photo-of': 'Add a photo',
		suggest: 'Suggest a change',
		suggestions: 'My suggestions',
		group: 'Places close together'
	};
	const detail = $derived.by(() => {
		switch (mapToolsStore.page) {
			case 'camera':
				return mouse.current
					? 'Or hold the right mouse button and drag'
					: 'Or use two fingers on the map';
			case 'hotlines':
				return 'These numbers work even when you’re offline';
			case 'contribute':
				return 'No account needed. Most take a minute.';
			case 'fix':
				return 'Which one is wrong?';
			case 'photo-of':
				return 'Of which place?';
			default:
				return undefined;
		}
	});
	const BACK: Partial<Record<MapPanelPage, MapPanelPage>> = {
		pins: 'layers',
		tools: 'layers',
		classes: 'layers',
		camera: 'tools',
		hotlines: 'more',
		contribute: 'more',
		fix: 'contribute',
		'photo-of': 'contribute'
	};
	/** These change their title as they go. */
	const ownHeader = $derived(
		['walking', 'measure', 'suggest', 'suggestions'].includes(mapToolsStore.page)
	);
	/** Tools sit where the next class does, unless a page is open there. */
	const onLeft = $derived(
		!['layers', 'pins', 'classes', 'more', 'group'].includes(mapToolsStore.page) &&
			mapView(route.route.id) === 'home'
	);

	let panel = $state<HTMLElement | null>(null);
	let opener: HTMLElement | null = null;
	let at = $state({ top: 0, left: 0 });

	$effect(() => {
		if (!mapToolsStore.open || !panel) return;
		const page = mapToolsStore.page;
		const stage = panel.offsetParent?.getBoundingClientRect() ?? new DOMRect();
		if (!panel.contains(document.activeElement)) {
			opener = document.activeElement as HTMLElement | null;
		}
		if (page === 'more') {
			const rect = document.querySelector('[data-more-filters]')?.getBoundingClientRect();
			if (rect) {
				at = {
					top: rect.bottom + 8 - stage.top,
					left: Math.max(16, Math.min(rect.left, window.innerWidth - 296))
				};
			}
		}
		if (page === 'group' && mapToolsStore.group) {
			const { x, y } = mapToolsStore.group.screen;
			const beside = x - panel.offsetWidth - 34;
			at = {
				top: Math.max(16, Math.min(y - 46, stage.height - panel.offsetHeight - 16)),
				left: beside < 16 ? x + 34 : beside
			};
		}
		panel.focus({ preventScroll: true });
	});

	// A tool ends with its page, however that closes.
	$effect(() => {
		if (mapToolsStore.open) return;
		const page = untrack(() => mapToolsStore.page);
		if (page === 'walking') travelTime.disable();
		if (page === 'measure') measure.disable();
	});

	// Another page beside the map takes the panel's place.
	afterNavigate(({ shallow }) => {
		if (!shallow) mapToolsStore.close();
	});

	function close() {
		mapToolsStore.close();
		opener?.focus({ preventScroll: true });
	}

	function addPhoto(place: Parameters<ComponentProps<typeof PlacePicker>['onpick']>[0]) {
		contributeStore.target = {
			kind: 'photo',
			entityType: place.kind === 'dorm' ? 'dorm' : 'building',
			id: Number(place.href.split('/').at(-1)),
			version: place.version,
			name: place.name,
			imageUrl: place.image,
			at: { lat: place.lat, lng: place.lon }
		};
		contributeStore.fromHub = true;
		mapToolsStore.show('suggest');
	}

	function onPointerDown(event: PointerEvent) {
		// A menu goes away on the next tap elsewhere; Layers stays for the map.
		if (!mapToolsStore.open || mapToolsStore.page !== 'more') return;
		const target = event.target as Element;
		if (panel?.contains(target) || target.closest('[data-more-filters]')) return;
		mapToolsStore.close();
	}
</script>

<svelte:window onpointerdown={onPointerDown} />

{#if mapToolsStore.open}
	{@const page = mapToolsStore.page}
	<div
		bind:this={panel}
		id="map-tools-panel"
		class="map-panel {page}"
		class:left={onLeft}
		role="dialog"
		tabindex="-1"
		aria-label={titles[page]}
		style:--more-top={`${at.top}px`}
		style:--more-left={`${at.left}px`}
		onkeydown={(event) => {
			if (event.key !== 'Escape') return;
			event.stopPropagation();
			close();
		}}
	>
		<Card>
			{#if !ownHeader && (page !== 'more' || phone.current)}
				<PanelHeader
					title={page === 'group'
						? `${mapToolsStore.group?.places.length} places close together`
						: titles[page]}
					{detail}
					onback={BACK[page] && (() => mapToolsStore.show(BACK[page] ?? 'layers'))}
					onclose={close}
				/>
			{/if}
			<svelte:boundary>
				{#snippet pending()}<EntitySkeleton variant="detail" label="Loading…" />{/snippet}
				{#snippet failed(_, retry)}
					<p>This isn’t loading right now.</p>
					<Button kind="secondary" onclick={retry}>Try again</Button>
				{/snippet}
				{#if page === 'layers'}
					<LayersPage {tilted} />
				{:else if page === 'pins'}
					<PinKeyPage />
				{:else if page === 'tools'}
					<ToolsPage />
				{:else if page === 'camera'}
					<CameraPage {tilted} />
				{:else if page === 'hotlines'}
					<HotlineList />
				{:else if page === 'contribute'}
					<HelpPage />
				{:else if page === 'fix'}
					<PlacePicker
						all
						onpick={(place) => {
							close();
							contributeStore.fixNext = true;
							void goto(place.href);
						}}
					/>
				{:else if page === 'photo-of'}
					<PlacePicker all onpick={addPhoto} />
				{:else if page === 'suggest' && contributeStore.target}
					{#key contributeStore.target}
						<SuggestPage target={contributeStore.target} onclose={close} />
					{/key}
				{:else if page === 'suggestions'}
					<SuggestionsPage onclose={close} />
				{:else if page === 'group'}
					<GroupPage />
				{:else if page === 'walking'}
					<WalkingPage onclose={close} />
				{:else if page === 'measure'}
					<MeasurePage onclose={close} />
				{:else if page === 'more'}
					<MorePage all={phone.current} />
				{:else}
					<p>Add your classes in the Planner and we’ll highlight their buildings here.</p>
					<Button href="/map/planner">
						{#snippet icon()}<DesignIcon name="planner" />{/snippet}
						Open the Planner
					</Button>
				{/if}
			</svelte:boundary>
		</Card>
	</div>
{/if}

<style>
	.map-panel {
		position: absolute;
		right: 5rem;
		bottom: calc(var(--mobile-bottom-nav-height) + 2rem);
		z-index: 32;
		width: 21.25rem;
		max-width: calc(100vw - 2rem);
		outline: none;
		pointer-events: auto;
	}

	.map-panel > :global(.card) {
		gap: 0.75rem;
		max-height: calc(100dvh - var(--map-top, 0px) - var(--mobile-bottom-nav-height) - 5rem);
		padding: 1rem;
		overflow-y: auto;
		overscroll-behavior: contain;
	}

	p {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	.left {
		top: calc(var(--map-edge) + var(--search-block, 0rem));
		right: auto;
		bottom: auto;
		left: var(--map-edge);
		width: var(--map-search-width);
	}

	.group,
	.more {
		top: var(--more-top);
		right: auto;
		bottom: auto;
		left: var(--more-left);
		width: 17.5rem;
	}

	.group {
		width: 20.625rem;
	}

	.more > :global(.card) {
		gap: 0.5rem;
		padding: 0.5rem 0.75rem;
	}

	@media (min-width: 64rem) {
		.map-panel:not(.left, .group, .more) {
			bottom: 3rem;
		}

		.left > :global(.card) {
			gap: 0.875rem;
			padding: 1.25rem;
		}
	}

	@media (max-width: 47.99rem) {
		.map-panel {
			top: auto;
			right: 0;
			bottom: var(--mobile-bottom-nav-height);
			left: 0;
			width: auto;
			max-width: none;
		}

		.map-panel > :global(.card) {
			gap: 0.75rem;
			padding: 1rem;
			border-radius: 1rem 1rem 0 0;
		}
	}
</style>

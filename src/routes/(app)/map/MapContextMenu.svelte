<script lang="ts">
	import type { MapMouseEvent, MapTouchEvent } from 'maplibre-gl';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import { getCampusSpots } from '#lib/functions/campus.remote.js';
	import { copyTextToClipboard } from '#lib/utils/clipboard.js';
	import { getMapEditStore, getMapStore, getMapToolsStore, getToast } from '#lib/utils/context.js';
	import { trapFocus } from '#lib/utils/focus-trap.js';
	import {
		directionsWith,
		droppedPinPath,
		formatSpot,
		type MapSpot
	} from '#lib/utils/map/dropped-pin.js';
	import { nameOfPoint } from '#lib/utils/nearby.js';
	import {
		openEphemeralOverlay,
		registerEphemeralOverlayDismisser
	} from '#lib/utils/overlay-stack.js';
	import { portal } from '#lib/utils/portal.js';
	import { getTransitMapPath } from '#lib/utils/route/route-links.js';

	/** Right-click for a menu, or press and hold to drop a pin, on empty map. */
	type MenuState = { x: number; y: number; spot: MapSpot };

	/** Hold this long without moving to drop a pin on a touch screen. */
	const LONG_PRESS_MS = 500;
	const LONG_PRESS_SLOP_PX = 10;

	const store = getMapStore();
	const mapEdit = getMapEditStore();
	const mapToolsStore = getMapToolsStore();
	const toast = getToast();

	/** The trip being planned, whose ends a spot can take. */
	const trip = $derived(page.route.id === '/(app)/map/directions' ? page.url : undefined);

	let menu = $state<MenuState | null>(null);
	let ignoreClicksUntil = 0;
	let panelEl = $state<HTMLDivElement | null>(null);

	onMount(() => registerEphemeralOverlayDismisser(() => (menu = null)));

	/** A press on a pin, route stop or other marker is not "empty map". */
	function onMarker(target: EventTarget | null): boolean {
		return target instanceof Element && target.closest('.maplibregl-marker') !== null;
	}

	const openMenu = (state: MenuState) =>
		openEphemeralOverlay(() => {
			menu = state;
		});

	/**
	 * While planning directions the spot is more likely a start or end, so the
	 * menu opens instead, as it does for a right-click.
	 */
	function pressAt(state: MenuState) {
		if (trip) openMenu(state);
		else void goto(droppedPinPath(state.spot));
	}

	$effect(() => {
		const map = store.getRawInstance();
		// The tools, and a form placing a pin, have their own use for a press.
		if (!map || mapToolsStore.open || store.pickingPin) return;
		const handleContextMenu = (event: MapMouseEvent) => {
			event.originalEvent.preventDefault();
			if (onMarker(event.originalEvent.target)) return;
			const spot = { lat: event.lngLat.lat, lon: event.lngLat.lng };
			if (mapEdit.enabled) {
				store.draftPin = spot;
				void goto('/map/add-event');
				return;
			}
			const fromMouse =
				(event.originalEvent as PointerEvent).pointerType !== 'touch' &&
				window.matchMedia('(hover: hover)').matches;
			(fromMouse ? openMenu : pressAt)({
				x: event.originalEvent.clientX,
				y: event.originalEvent.clientY,
				spot
			});
		};
		// iOS Safari never fires contextmenu, so a held finger opens the same
		// menu. Android fires both; the second open just replaces the first.
		let pressTimer: ReturnType<typeof setTimeout> | null = null;
		let pressStart: { x: number; y: number } | null = null;
		const cancelPress = () => {
			if (pressTimer) clearTimeout(pressTimer);
			pressTimer = null;
			pressStart = null;
		};
		const handleTouchStart = (event: MapTouchEvent) => {
			cancelPress();
			const touch = event.originalEvent.touches[0];
			if (event.originalEvent.touches.length !== 1 || !touch) return;
			if (onMarker(event.originalEvent.target)) return;
			const { lngLat } = event;
			pressStart = { x: touch.clientX, y: touch.clientY };
			pressTimer = setTimeout(() => {
				const at = pressStart;
				cancelPress();
				if (!at) return;
				// The finger lifts over the menu it just opened; some browsers turn
				// that lift into a click on whichever item sits under it.
				ignoreClicksUntil = Date.now() + 450;
				navigator.vibrate?.(10);
				pressAt({ ...at, spot: { lat: lngLat.lat, lon: lngLat.lng } });
			}, LONG_PRESS_MS);
		};
		const handleTouchMove = (event: MapTouchEvent) => {
			const touch = event.originalEvent.touches[0];
			if (!pressStart || !touch) return;
			if (
				Math.hypot(touch.clientX - pressStart.x, touch.clientY - pressStart.y) > LONG_PRESS_SLOP_PX
			) {
				cancelPress();
			}
		};

		map.on('contextmenu', handleContextMenu);
		map.on('touchstart', handleTouchStart);
		map.on('touchmove', handleTouchMove);
		map.on('touchend', cancelPress);
		map.on('touchcancel', cancelPress);
		map.on('movestart', cancelPress);
		return () => {
			cancelPress();
			map.off('contextmenu', handleContextMenu);
			map.off('touchstart', handleTouchStart);
			map.off('touchmove', handleTouchMove);
			map.off('touchend', cancelPress);
			map.off('touchcancel', cancelPress);
			map.off('movestart', cancelPress);
		};
	});

	// Clamp to the viewport once the panel has a size; right-clicks near the
	// bottom/right edge would otherwise push the menu off-screen.
	const clamped = $derived.by(() => {
		const state = menu;
		if (!state) return null;
		const width = panelEl?.offsetWidth ?? 0;
		const height = panelEl?.offsetHeight ?? 0;
		if (typeof window === 'undefined') return { left: state.x, top: state.y };
		return {
			left: Math.max(8, Math.min(state.x, window.innerWidth - width - 8)),
			top: Math.max(8, Math.min(state.y, window.innerHeight - height - 8))
		};
	});

	function close() {
		menu = null;
	}

	async function copyCoordinates() {
		if (!menu) return;
		const coords = formatSpot(menu.spot);
		close();
		try {
			await copyTextToClipboard(coords);
			toast.show(`Copied ${coords}.`, 'success');
		} catch {
			toast.show('Couldn’t copy the coordinates.', 'error');
		}
	}

	$effect(() => {
		if (!menu || !panelEl) return;
		return trapFocus(panelEl, { onEscape: close });
	});

	function handleDocumentPointerDown(event: PointerEvent) {
		if (!menu) return;
		const target = event.target;
		if (!(target instanceof Node)) return;
		if (panelEl?.contains(target)) return;
		close();
	}
</script>

<svelte:window onpointerdown={handleDocumentPointerDown} />

{#if menu && clamped}
	{@const spot = menu.spot}
	<div
		bind:this={panelEl}
		class="map-context-menu"
		style={`left: ${clamped.left}px; top: ${clamped.top}px;`}
		role="dialog"
		aria-label="Map options"
		use:portal
		onclickcapture={(event) => {
			if (Date.now() < ignoreClicksUntil) {
				event.preventDefault();
				event.stopPropagation();
			}
		}}
	>
		<svelte:boundary>
			{#snippet pending()}{/snippet}
			{#snippet failed()}{/snippet}
			{@const near = nameOfPoint(await getCampusSpots(), spot, 250)}
			{#if near}<p>Near {near}</p>{/if}
		</svelte:boundary>
		<a href={directionsWith('to', spot, 'Dropped pin', trip)} onclick={close}>
			<DesignIcon name="directions" size={18} />
			Directions to here
		</a>
		<a href={directionsWith('from', spot, 'Dropped pin', trip)} onclick={close}>
			<DesignIcon name="start" size={18} />
			Directions from here
		</a>
		{#if !trip}
			<a href={droppedPinPath(spot)} onclick={close}>
				<DesignIcon name="pin" size={18} />
				Drop a pin
			</a>
		{/if}
		<a href={getTransitMapPath(spot)} target="_blank" rel="noreferrer" onclick={close}>
			<DesignIcon name="map-line" size={18} />
			Printable jeep map
		</a>
		<button type="button" onclick={copyCoordinates}>
			<DesignIcon name="copy" size={18} />
			Copy {formatSpot(spot)}
		</button>
	</div>
{/if}

<style>
	.map-context-menu {
		position: fixed;
		z-index: 40;
		display: grid;
		width: 15.625rem;
		padding-block: 0.25rem;
		border-radius: var(--radius-xl);
		background: var(--theme-surface);
		box-shadow: var(--shadow-panel);
		color: var(--theme-text);
	}

	p {
		padding: 0.75rem 0.875rem 0.375rem;
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
	}

	a,
	button {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 2.75rem;
		padding-inline: 0.875rem;
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
		text-align: left;
		cursor: pointer;
	}

	a:hover,
	button:hover {
		background: var(--theme-soft);
	}

	a:focus-visible,
	button:focus-visible {
		outline: 3px solid var(--theme-focus);
		outline-offset: -3px;
	}
</style>

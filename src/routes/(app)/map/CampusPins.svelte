<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { tick } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { Marker } from 'svelte-maplibre';
	import MapEntityPin from '#lib/components/map/MapEntityPin.svelte';
	import PinGlyph from '#lib/components/map/PinGlyph.svelte';
	import LineIcon from '#lib/components/map-chrome/LineIcon.svelte';
	import { CAMPUS_DEFAULT_CAMERA } from '#lib/constants/map/terrain.js';
	import { getMapStore, getSearchInfo } from '#lib/utils/context.js';
	import {
		campusLabelOffset,
		groupPins,
		indexPins,
		pinBounds,
		pinId,
		type CampusPin,
		type PinGroup
	} from '#lib/utils/map/pin-clusters.js';
	import BuildingMarkers from './BuildingMarkers.svelte';
	import DormMarkers from './DormMarkers.svelte';
	import PlaceMarkers from './PlaceMarkers.svelte';
	import OrgMarkers from './OrgMarkers.svelte';

	const map = getMapStore();
	const search = getSearchInfo();
	let buildings = $state.raw<CampusPin[]>([]);
	let dorms = $state.raw<CampusPin[]>([]);
	let places = $state.raw<CampusPin[]>([]);
	let orgs = $state.raw<CampusPin[]>([]);
	const pins = $derived([...buildings, ...dorms, ...places, ...orgs]);
	const candidates = $derived(indexPins(pins));
	const selected = $derived.by(() => {
		const id = Number(page.params.id);
		const route = page.route.id;
		// Prefer the URL for direct entry and for different places with the same name.
		if (route === '/(app)/map/buildings/[id]') return buildings.find((p) => p.target.id === id);
		if (route === '/(app)/map/dorms/[id]') return dorms.find((p) => p.target.id === id);
		if (route === '/(app)/map/places/[id]') return places.find((p) => p.target.id === id);
		if (route === '/(app)/map/organizations/[id]') return orgs.find((p) => p.target.id === id);
		return pins.find(({ target }) => search.isActiveMarker(target.name, target.entityType));
	});

	let groups = $state.raw<PinGroup[]>([]);
	let campusOffset = $state.raw<[number, number]>();
	let choices = $state.raw<CampusPin[]>([]);
	let dialog: HTMLDialogElement;
	let request = 0;

	$effect(() => {
		const instance = map.getRawInstance();
		if (!instance) return;
		const active = selected;
		const inBounds = candidates;
		const container = instance.getContainer();
		let previous: PinGroup[] | undefined;

		function layout() {
			if (!instance) return;
			const bounds = instance.getBounds();
			const visible = inBounds({
				west: bounds.getWest(),
				east: bounds.getEast(),
				north: bounds.getNorth(),
				south: bounds.getSouth()
			});
			const next = groupPins(
				visible,
				{
					width: container.clientWidth,
					height: container.clientHeight,
					project: (point) => instance.project(point)
				},
				active,
				instance.getZoom() >= 18
			);
			// Keep the wide-view label clear of the building panel and its attribution.
			const viewport = map.buildingViewport;
			campusOffset =
				instance.getZoom() < 15
					? campusLabelOffset(
							next,
							instance.project(CAMPUS_DEFAULT_CAMERA.center),
							container.clientWidth,
							viewport?.size[1] ?? container.clientHeight,
							viewport ? container.clientWidth - viewport.size[0] : 0
						)
					: undefined;
			// MapLibre moves the markers itself. Avoid a Svelte update when the
			// camera changes without changing offsets, labels or cluster membership.
			if (
				previous &&
				previous.length === next.length &&
				previous.every((before, i) => {
					const after = next[i];
					return (
						before.label === after.label &&
						before.offset[0] === after.offset[0] &&
						before.offset[1] === after.offset[1] &&
						before.pins.length === after.pins.length &&
						before.pins.every((pin, j) => pin === after.pins[j])
					);
				})
			)
				return;
			previous = next;
			groups = next;
		}
		layout();
		// MapLibre emits move on zoom, pitch and rotation as well as pan.
		instance.on('move', layout);
		instance.on('resize', layout);
		return () => {
			instance.off('move', layout);
			instance.off('resize', layout);
		};
	});

	function choose({ target }: CampusPin) {
		dialog.close();
		switch (target.entityType) {
			case 'building':
				return goto(resolve(`map/buildings/${target.id}`));
			case 'dorm':
				return goto(resolve(`map/dorms/${target.id}`));
			case 'organization':
				return goto(resolve(`map/organizations/${target.id}`));
			case 'place':
				return goto(resolve(`map/places/${target.id}`));
		}
	}

	function showList(members: CampusPin[]) {
		choices = members.slice().sort((a, b) => a.target.name.localeCompare(b.target.name));
		dialog.showModal();
	}

	function expand(members: CampusPin[]) {
		const instance = map.getRawInstance();
		if (!instance) return;
		const serial = ++request;
		const keyboard = document.activeElement?.matches(':focus-visible');
		instance.stop();
		const bounds = pinBounds(members);
		const maxZoom = Math.min(19, instance.getMaxZoom());
		const [sw, ne] = bounds;
		if ((sw[0] === ne[0] && sw[1] === ne[1]) || instance.getZoom() >= maxZoom - 0.01) {
			showList(members);
			return;
		}

		const container = instance.getContainer();
		const { clientWidth: w, clientHeight: h } = container;
		const viewport = map.buildingViewport;
		const [width, height] = viewport?.size ?? [w, h];
		if (width < 80 || height < 80) {
			showList(members);
			return;
		}
		const x = Math.min(52, width / 4);
		const y = Math.min(124, height / 4);
		const camera = instance.cameraForBounds(bounds, {
			bearing: instance.getBearing(),
			maxZoom,
			padding: { left: x, right: x, top: y, bottom: y }
		});
		const targetZoom = camera?.zoom;
		if (targetZoom == null || targetZoom <= instance.getZoom()) {
			showList(members);
			return;
		}
		// A gesture or a second zoom can cancel this transition. Only open a list
		// for the completed request, after the final projected positions have settled.
		instance.once('moveend', async () => {
			await tick();
			if (
				request !== serial ||
				instance.isMoving() ||
				Math.abs(instance.getZoom() - targetZoom) > 0.01
			)
				return;
			const separate = new Set(
				groups.filter((g) => g.pins.length === 1).map((g) => pinId(g.pins[0]))
			);
			if (members.some((p) => !separate.has(pinId(p)))) showList(members);
			else if (keyboard) {
				container
					.querySelector<HTMLButtonElement>(`[data-campus-pin="${pinId(members[0])}"]`)
					?.focus({ preventScroll: true });
			}
		});
		map.releaseBuilding();
		instance.easeTo({
			...camera,
			duration: prefersReducedMotion.current ? 0 : 260
		});
	}

	const typeLabels = {
		building: 'Building',
		dorm: 'Dorm',
		privateDorm: 'Private dorm',
		office: 'Office',
		organization: 'Organization',
		landmark: 'Landmark',
		establishment: 'Establishment'
	};
</script>

<BuildingMarkers onPins={(pins) => (buildings = pins)} />
<DormMarkers onPins={(pins) => (dorms = pins)} />
<PlaceMarkers onPins={(pins) => (places = pins)} />
<OrgMarkers onPins={(pins) => (orgs = pins)} />

{#if campusOffset}
	<Marker
		offset={campusOffset}
		lngLat={CAMPUS_DEFAULT_CAMERA.center}
		interactive={false}
		class="pointer-events-none"
	>
		<span class="campus-label">Campus</span>
	</Marker>
{/if}

{#each groups as group (pinId(group.pins[0]))}
	{@const pin = group.pins[0]}
	{#if group.pins.length === 1}
		<MapEntityPin
			label={pin.target.name}
			labelVisible={group.label}
			target={pin.target}
			lngLat={pin.lngLat}
			offset={group.offset}
			tone={pin.tone}
			active={pin === selected}
			dimmed={!!selected}
			onclick={() => choose(pin)}
		>
			<PinGlyph name={pin.icon} size={pin.tone === 'building' ? 20 : 18} />
		</MapEntityPin>
	{:else}
		<Marker lngLat={pin.lngLat} offset={group.offset} onclick={() => expand(group.pins)}>
			<button
				type="button"
				class="map-pin-cluster"
				aria-label="Show {group.pins.length} places"
				title={group.pins
					.slice(0, 3)
					.map((p) => p.target.name)
					.join(' · ')}>{group.pins.length}</button
			>
		</Marker>
	{/if}
{/each}

<dialog bind:this={dialog} aria-labelledby="nearby-title">
	<header>
		<h2 id="nearby-title">Choose a place</h2>
		<button type="button" aria-label="Close" onclick={() => dialog.close()}
			><LineIcon name="Close" /></button
		>
	</header>
	<ul>
		{#each choices as pin (pinId(pin))}
			<li>
				<button type="button" onclick={() => choose(pin)}>
					<span class="symbol"><PinGlyph name={pin.icon} size={20} /></span>
					<span>{pin.target.name}<small>{typeLabels[pin.tone]}</small></span>
					<LineIcon name="ChevronRight" size={16} />
				</button>
			</li>
		{/each}
	</ul>
</dialog>

<style>
	button {
		cursor: pointer;
	}
	button:focus-visible {
		outline: 3px solid var(--theme-focus);
		outline-offset: 2px;
	}
	.map-pin-cluster {
		display: grid;
		place-items: center;
		height: 36px;
		min-width: 36px;
		padding: 0 4px;
		border-radius: 999px;
		border: 2px solid white;
		background: var(--theme-accent-fill);
		color: white;
		font: 700 14px/1 var(--font-sans, sans-serif);
		font-variant-numeric: tabular-nums;
		box-shadow:
			0 2px 6px #130b0752,
			0 0 0 3px color-mix(in srgb, var(--theme-accent-fill) 25%, transparent);
	}
	.map-pin-cluster:hover {
		filter: brightness(1.18);
	}
	.campus-label {
		display: block;
		font-size: 14px;
		font-weight: 700;
		letter-spacing: 0.05em;
		color: var(--theme-text);
		text-shadow:
			0 0 4px var(--theme-surface),
			0 0 4px var(--theme-surface);
		pointer-events: none;
	}
	dialog {
		position: fixed;
		inset: auto 0 8px;
		margin: 0 auto;
		width: min(400px, calc(100% - 16px));
		max-width: none;
		max-height: min(66dvh, 520px);
		padding: 0 12px calc(12px + env(safe-area-inset-bottom));
		border: 0;
		border-radius: 24px;
		background: var(--theme-surface);
		color: var(--theme-text);
		box-shadow: 0 12px 42px #1e12102b;
		font: 500 15px/1.35 var(--font-sans, sans-serif);
		pointer-events: auto;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	dialog::backdrop {
		background: rgb(21 15 13 / 45%);
	}
	header,
	li button {
		display: flex;
		align-items: center;
		gap: 12px;
		justify-content: space-between;
		width: 100%;
	}
	header {
		padding: 16px 4px 12px;
		position: sticky;
		top: 0;
		background: inherit;
	}
	h2 {
		font-size: 18px;
		font-weight: 700;
	}
	header button,
	.symbol {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		flex-shrink: 0;
		border-radius: 50%;
		background: var(--theme-surface-3);
	}
	.symbol {
		background: var(--theme-accent-soft);
		color: var(--theme-accent-text);
	}
	li button {
		padding: 10px 8px;
		border-radius: 12px;
		text-align: left;
	}
	li button:hover {
		background: var(--theme-surface-3);
	}
	li span:nth-child(2) {
		flex: 1;
		overflow-wrap: anywhere;
	}
	small {
		display: block;
		font-size: 13px;
		color: var(--theme-text-muted);
	}
	@media (min-width: 768px) {
		dialog {
			inset: 0;
			margin: auto;
		}
	}
</style>

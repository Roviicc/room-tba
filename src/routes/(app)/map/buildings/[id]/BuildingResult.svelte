<script lang="ts">
	import { snapshot } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { untrack, tick } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import Box from '@lucide/svelte/icons/box';
	import Printer from '@lucide/svelte/icons/printer';
	import LineIcon from '#lib/components/map-chrome/LineIcon.svelte';
	import { MAPTILER_COPYRIGHT_URL, OSM_COPYRIGHT_URL } from '#lib/constants/data-license.js';
	import BuildingPhoto from '#lib/components/entity/BuildingPhoto.svelte';
	import EntityStreetAddress from '#lib/components/entity/EntityStreetAddress.svelte';
	import EntityLastUpdated from '#lib/components/new/EntityLastUpdated.svelte';
	import { crFacilityLabel, sanitizeCrFacilities } from '#lib/constants/map/cr-facilities.js';
	import type { getBuildingById } from '#lib/functions/buildings.remote.js';
	import { getOrgsByBuildingId } from '#lib/functions/organizations.remote.js';
	import { getRoomsByBuildingId } from '#lib/functions/rooms.remote.js';
	import {
		getMapStore,
		getMapTypeStore,
		getModalStore,
		getSavedPlacesStore,
		getSearchInfo,
		getTermStore,
		getToast,
		getUserLocation
	} from '#lib/utils/context.js';
	import { buildingViewport, moveCamera } from '#lib/utils/map/camera.js';
	import { copyTextToClipboard } from '#lib/utils/clipboard.js';
	import { getGoogleMapsPinUrl } from '#lib/utils/google-maps-links.js';
	import { getTransitMapPath } from '#lib/utils/route/route-links.js';
	import BuildingRooms from './BuildingRooms.svelte';
	import { captureRoomPosition, restoreRoomPosition, type RoomPosition } from './room-position.js';

	const { building }: { building: Awaited<ReturnType<typeof getBuildingById>> } = $props();
	const map = getMapStore();
	const mapType = getMapTypeStore();
	const search = getSearchInfo();
	const savedPlaces = getSavedPlacesStore();
	const modal = getModalStore();
	const termStore = getTermStore();
	const toast = getToast();
	const location = getUserLocation();
	const phone = new MediaQuery('(max-width:639px)');
	const reducedMotion = new MediaQuery('(prefers-reduced-motion:reduce)');
	const tabs = ['Overview', 'Rooms', 'Photos'] as const;
	type Tab = (typeof tabs)[number];
	let tab = $state<Tab>('Overview');
	let collapsed = $state(false);
	let sheet: HTMLElement;
	let credits: HTMLElement;
	let dialog: HTMLDialogElement;
	let startY = 0;
	let dragged = false;
	let counts = $state.raw<Map<number, number> | null>(null);
	const rooms = $derived(getRoomsByBuildingId(building.id));
	const orgs = $derived(getOrgsByBuildingId(building.id));
	const facilities = $derived(sanitizeCrFacilities(building.crFacilities));
	const total = $derived(counts && [...counts.values()].reduce((a, c) => a + c, 0));
	const name = $derived(building.buildingName);
	const coords = $derived(building.lat + ', ' + building.lon);
	const pin = $derived(getGoogleMapsPinUrl(building.lat, building.lon, name));
	const directions = $derived(
		resolve('map/directions') +
			'?' +
			new URLSearchParams({ to: building.lat + ',' + building.lon, name })
	);
	const saved = $derived(savedPlaces.isSaved(page.url.pathname));

	let roomQuery = $state('');
	let selectedRoom: number | null = null;
	let pendingPosition = $state.raw<RoomPosition>();

	snapshot({
		id: 'building-panel',
		capture: () => ({
			buildingId: building.id,
			tab,
			query: roomQuery,
			termId: termStore.activeTermId,
			position: captureRoomPosition(sheet, selectedRoom)
		}),
		restore: (visit) => {
			if (visit.buildingId !== building.id) return;
			tab = visit.tab;
			roomQuery = visit.query;
			pendingPosition = visit.position;
			const termId = visit.termId;
			if (termId != null && termId !== termStore.activeTermId) {
				void termStore.init().then(() => {
					if (sheet?.isConnected && termStore.terms.some((term) => term.id === termId)) {
						termStore.activeTermId = termId;
					}
				});
			}
		}
	});

	// The history entry can arrive before the rooms query or the filtered rows.
	$effect(() => {
		const position = pendingPosition;
		if (!position || (tab !== 'Photos' && !rooms.current)) return;
		const frame = requestAnimationFrame(() => {
			restoreRoomPosition(sheet, position);
			pendingPosition = undefined;
		});
		return () => cancelAnimationFrame(frame);
	});

	$effect(() => {
		const path = page.url.pathname;
		const value = name;
		untrack(() => {
			savedPlaces.record(path, value);
			search.updateQuery({ category: 'building', type: 'result', value });
		});
	});

	// One grouped request per term. Unavailable counts are distinct from zero classes.
	$effect(() => {
		const term = termStore.activeTermId;
		counts = null;
		if (term == null) return;
		const controller = new AbortController();
		const params = new URLSearchParams({ building_id: String(building.id), term_id: String(term) });
		fetch('/api/rooms/class-counts?' + params, { signal: controller.signal })
			.then(async (response) => {
				if (!response.ok) return;
				const result: { success: boolean; data: { roomId: number; count: number }[] } =
					await response.json();
				if (result.success && !controller.signal.aborted)
					counts = new Map(result.data.map((row) => [row.roomId, row.count]));
			})
			.catch(() => {
				/* Keep browsing available offline. */
			});
		return () => controller.abort();
	});

	// Measure the final layout before animating. Height can change to or from auto
	// (collapsed), or without a transition when the keyboard or reduced motion is on.
	let reposition: ((tilt?: boolean) => void) | undefined;
	$effect(() => {
		const instance = map.getRawInstance();
		if (!instance) return;
		const mobile = phone.current;
		if (!mobile) collapsed = false;
		const canvas = instance.getContainer();
		const center: [number, number] = [building.lon, building.lat];
		let animation: Animation | undefined;
		let previousHeight = 0;
		let previousWidth = 0;

		const layout = (tilt = false) => {
			const reduce = reducedMotion.current;
			const previous = map.buildingViewport;
			const attached = !previous || previous.center || tilt;
			const from = animation ? sheet.getBoundingClientRect().height : previousHeight;
			animation?.cancel();
			animation = undefined;
			const rect = sheet.getBoundingClientRect();
			const viewport = buildingViewport(
				canvas.getBoundingClientRect(),
				rect,
				mobile,
				credits.offsetHeight + 4
			);
			if (attached) viewport.center = center;
			map.buildingViewport = viewport;
			const changed =
				!previous ||
				previous.size[0] !== viewport.size[0] ||
				previous.size[1] !== viewport.size[1] ||
				previous.offset[1] !== viewport.offset[1];

			if (mobile && !reduce && from && from !== rect.height && previousWidth === rect.width) {
				animation = sheet.animate([{ height: `${from}px` }, { height: `${rect.height}px` }], {
					duration: 240,
					easing: 'cubic-bezier(.2,.75,.25,1)'
				});
			}
			previousHeight = rect.height;
			previousWidth = rect.width;
			if (changed || tilt) {
				moveCamera(instance, viewport, reduce ? 0 : 260, tilt ? { pitch: 55, zoom: 18 } : {});
			}
		};

		const observer = new ResizeObserver(() => {
			if (animation?.playState !== 'running') layout();
		});
		observer.observe(canvas);
		observer.observe(sheet);
		observer.observe(credits);
		// A software keyboard can shrink the panel container but leave the canvas alone.
		if (sheet.parentElement) observer.observe(sheet.parentElement);
		const release = () => map.releaseBuilding();
		instance.on('dragstart', release);
		instance.on('rotatestart', release);
		reposition = layout;
		// An instant camera move synchronously dispatches MapLibre events. Do not
		// subscribe this effect to reactive state read by those event listeners.
		untrack(layout);
		return () => {
			instance.off('dragstart', release);
			instance.off('rotatestart', release);
			observer.disconnect();
			animation?.cancel();
			instance.stop();
			map.buildingViewport = undefined;
			instance.setPadding({ top: 0, left: 0, right: 0, bottom: 0 });
			reposition = undefined;
		};
	});

	$effect(() => {
		// Handle a second tab or handle press while the first animation is running.
		void tab;
		void collapsed;
		untrack(() => reposition?.());
	});

	// If input blur expands the header between pointer down and click, the
	// touched link moves out from under the pointer and the click is lost.
	function keepSearchFocus(event: MouseEvent) {
		if (!phone.current || !sheet.querySelector('.room-search input:focus')) return;
		if (event.target instanceof Element && event.target.closest('a,button,summary')) {
			event.preventDefault();
		}
	}

	async function select(next: Tab) {
		tab = next;
		collapsed = false;
		await tick();
		sheet.scrollTop = 0;
	}

	function moveTab(event: KeyboardEvent, index: number) {
		const target = (
			{ ArrowRight: (index + 1) % 3, ArrowLeft: (index + 2) % 3, Home: 0, End: 2 } as Record<
				string,
				number
			>
		)[event.key];
		if (target == null) return;
		event.preventDefault();
		select(tabs[target]);
		sheet.querySelectorAll<HTMLButtonElement>('[role="tab"]')[target]?.focus();
	}

	function save() {
		const nowSaved = savedPlaces.toggle(page.url.pathname, name);
		toast.show(nowSaved ? 'Saved' : 'Removed from Saved', 'success');
	}

	async function copy(value: string, message: string) {
		try {
			await copyTextToClipboard(value);
			toast.show(message, 'success');
		} catch {
			toast.show('Couldn’t copy to clipboard', 'error');
		}
	}

	async function share() {
		if (navigator.share) {
			try {
				await navigator.share({ title: name, url: page.url.href });
				return;
			} catch (error) {
				if (error instanceof Error && error.name === 'AbortError') return;
			}
		}
		await copy(page.url.href, 'Link copied');
	}

	$effect(() => {
		if (modal.open) dialog?.close();
	});

	function suggest() {
		dialog.close();
		modal.openModal('modify-suggestion', {
			id: building.id,
			version: building.version,
			buildingName: name,
			directions: building.directions ?? ''
		});
	}
</script>

<div class="credits" bind:this={credits}>
	© Room TBA · <a href={OSM_COPYRIGHT_URL} target="_blank" rel="noopener noreferrer"
		>© OpenStreetMap contributors</a
	>
	{#if mapType.type === 'satellite'}
		/ <a href={MAPTILER_COPYRIGHT_URL} target="_blank" rel="noopener noreferrer">© MapTiler</a>
	{:else}
		/ <a href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer">OpenFreeMap</a>
	{/if}
</div>
<section
	class="building-sheet"
	class:expanded={tab === 'Rooms'}
	class:collapsed
	bind:this={sheet}
	aria-label={name}
	onmousedowncapture={keepSearchFocus}
>
	<button
		class="handle"
		aria-label={collapsed ? 'Expand building details' : 'Collapse building details'}
		aria-expanded={!collapsed}
		onpointerdown={(e) => {
			startY = e.clientY;
			dragged = false;
			e.currentTarget.setPointerCapture(e.pointerId);
		}}
		onpointerup={(e) => {
			const delta = e.clientY - startY;
			dragged = Math.abs(delta) > 16;
			if (dragged) collapsed = delta > 0;
		}}
		onclick={(e) => {
			if (!dragged || !e.detail) collapsed = !collapsed;
		}}
	>
	</button>
	<a class="back" href={resolve('map/buildings')}
		><LineIcon name="Back" size={16} />Back to buildings</a
	>
	<header>
		<h2>{name}</h2>
		<button class="circle share" onclick={share} aria-label="Share building"
			><LineIcon name="Share" /></button
		>
		<a class="circle" href={resolve('map')} aria-label="Close building details"
			><LineIcon name="Close" /></a
		>
	</header>
	<div class="facts">
		<span>{building.buildingType === 'admin' ? 'Administrative' : 'Class building'}</span>
		{#if rooms.current}<span
				>{rooms.current.length} {rooms.current.length === 1 ? 'room' : 'rooms'}</span
			>{/if}
		{#if total != null}<span>{total} {total === 1 ? 'class' : 'classes'}</span>{/if}
	</div>
	{#if !collapsed}
		<div class="controls">
			<div class="actions">
				<a href={directions} onclick={() => location.requestLocation()}
					><span><LineIcon name="Directions" /></span>Directions</a
				>
				<button onclick={save} aria-pressed={saved}
					><span><LineIcon name={saved ? 'Check' : 'Bookmark'} /></span>{saved
						? 'Saved'
						: 'Save'}</button
				>
				<button class="wide-share" onclick={share}
					><span><LineIcon name="Share" /></span>Share</button
				>
				<button onclick={() => dialog.showModal()} aria-haspopup="dialog"
					><span><LineIcon name="More" /></span>More</button
				>
			</div>
			<div class="tabs" role="tablist" aria-label="Browse building">
				{#each tabs as label, i (label)}
					<button
						id={'tab-' + label}
						role="tab"
						aria-selected={tab === label}
						aria-controls="building-content"
						tabindex={tab === label ? 0 : -1}
						onkeydown={(event) => moveTab(event, i)}
						onclick={() => select(label)}
					>
						<img
							src={'/ui/browse-' + label.toLowerCase() + '.svg'}
							alt=""
							width="22"
							height="22"
						/>{label}
					</button>
				{/each}
			</div>
		</div>
		<div id="building-content" role="tabpanel" aria-labelledby={'tab-' + tab}>
			{#if tab === 'Photos'}
				<div class="photos">
					<BuildingPhoto
						{name}
						imageUrl={building.imageUrl}
						lat={building.lat}
						lon={building.lon}
						panoId={building.streetViewPanoId}
						captured={building.streetViewCaptured}
					/>
					<div class="no-photo">
						<img src="/ui/browse-photos.svg" width="48" height="48" alt="" />
						<h3>No photos yet</h3>
						<p>There are no photos of {name} yet.</p>
					</div>
				</div>
			{:else}
				{#if tab === 'Overview'}
					<div class="address">
						<LineIcon name="Pin" />
						<div>
							<EntityStreetAddress lat={building.lat} lon={building.lon} />
							<strong>{building.lat.toFixed(5)}, {building.lon.toFixed(5)}</strong>
							{#if building.directions}<p>{building.directions}</p>{/if}
						</div>
						<button aria-label="Copy coordinates" onclick={() => copy(coords, 'Coordinates copied')}
							><LineIcon name="Copy" /></button
						>
						<a href={pin} target="_blank" rel="noopener noreferrer" aria-label="Open in Google Maps"
							><LineIcon name="External" /></a
						>
					</div>
				{/if}
				{#if rooms.current}
					<BuildingRooms
						rooms={rooms.current}
						{counts}
						bind:query={roomQuery}
						onchoose={(id) => (selectedRoom = id)}
						preview={tab === 'Overview'}
						showAll={() => select('Rooms')}
					/>
				{:else if rooms.error}
					<p role="alert">
						Couldn’t load rooms. <button onclick={() => rooms.refresh()}>Try again</button>
					</p>
				{:else}
					<p role="status">Loading rooms…</p>
				{/if}
				{#if tab === 'Overview'}
					{#if facilities.length}
						<div class="extra">
							<h3>CR facilities</h3>
							<p>{facilities.map(crFacilityLabel).join(' · ')}</p>
						</div>
					{/if}
					{#if orgs.current?.length}
						<div class="extra">
							<h3>Orgs & offices here</h3>
							{#each orgs.current as org (org.id)}
								<a href={resolve(`map/organizations/${org.id}`)}
									>{org.name} <LineIcon name="ChevronRight" size={16} /></a
								>
							{/each}
						</div>
					{/if}
				{/if}
			{/if}
		</div>
	{/if}
</section>

<dialog aria-labelledby="actions-title" bind:this={dialog} closedby="any">
	<header>
		<h3 id="actions-title">More actions</h3>
		<button class="circle" aria-label="Close actions" onclick={() => dialog.close()}
			><LineIcon name="Close" /></button
		>
	</header>
	<div class="more-list">
		<button
			onclick={async () => {
				dialog.close();
				if (phone.current) collapsed = true;
				await tick();
				reposition?.(true);
			}}><Box size={18} />3D view <LineIcon name="ChevronRight" size={16} /></button
		>
		<a href={pin} target="_blank" rel="noopener noreferrer"
			><LineIcon name="External" size={18} />Open in Google Maps <LineIcon
				name="ChevronRight"
				size={16}
			/></a
		>
		<button onclick={suggest}
			><LineIcon name="Edit" size={18} />Suggest an edit <LineIcon
				name="ChevronRight"
				size={16}
			/></button
		>
		<a
			href={getTransitMapPath({ lat: building.lat, lon: building.lon, name })}
			target="_blank"
			rel="noopener noreferrer"
			><Printer size={18} />Printable map <LineIcon name="ChevronRight" size={16} /></a
		>
		<button onclick={() => copy(page.url.href, 'Link copied')}
			><LineIcon name="Copy" size={18} />Copy link <LineIcon
				name="ChevronRight"
				size={16}
			/></button
		>
	</div>
	<div class="history">
		<EntityLastUpdated
			updatedAt={building.updatedAt}
			lastEditedBy={building.lastEditedBy}
			entityType="building"
			entityId={building.id}
			entityName={name}
		/>
	</div>
</dialog>

<style>
	.building-sheet,
	dialog {
		background: var(--theme-surface);
		color: var(--theme-text);
		box-shadow:
			0 8px 32px #170b0624,
			0 2px 6px #170b060d;
		pointer-events: auto;
		border-radius: 24px;
		padding: 20px;
		overscroll-behavior: contain;
		overflow: auto;
	}
	.building-sheet {
		width: 408px;
		max-height: 100%;
		min-height: 0;
		scrollbar-width: thin;
	}
	.credits {
		display: none;
	}
	.handle,
	.circle.share {
		display: none;
	}
	.back {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 14px;
		font-weight: 600;
		color: var(--theme-text-2);
		margin-bottom: 14px;
	}
	header,
	.facts,
	.actions,
	.tabs,
	.address,
	.extra a,
	.more-list > * {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	h2 {
		flex: 1;
		min-width: 0;
		font-size: 24px;
		font-weight: 700;
		line-height: 32px;
		overflow-wrap: anywhere;
	}
	h3 {
		font-size: 20px;
		line-height: 28px;
		font-weight: 600;
	}
	.circle {
		display: grid;
		place-items: center;
		background: var(--theme-surface-2);
		width: 32px;
		height: 32px;
		border-radius: 50%;
		flex: none;
	}
	.facts {
		margin-top: 4px;
		font-size: 14px;
		line-height: 20px;
		color: var(--theme-text-2);
		flex-wrap: wrap;
		row-gap: 0;
	}
	.facts span + span::before {
		content: '·';
		margin-right: 8px;
	}
	.controls {
		display: flex;
		flex-direction: column-reverse;
		gap: 16px;
		margin-top: 16px;
	}
	.actions > * {
		display: flex;
		flex: 1;
		align-items: center;
		justify-content: center;
		flex-direction: column;
		gap: 4px;
		font-size: 12px;
		font-weight: 500;
		line-height: 16px;
		color: var(--theme-accent-text);
	}
	.actions span {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		background: var(--theme-accent-soft);
		border-radius: 999px;
	}
	.actions a span {
		background: var(--theme-accent-fill);
		color: white;
	}
	.tabs button {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		flex: 1;
		height: 38px;
		border-radius: 999px;
		font-size: 14px;
		line-height: 20px;
		background: var(--theme-surface);
		border: 1px solid var(--theme-border);
		box-shadow:
			0 3px 4px #170b060f,
			0 2px 1px #170b0629;
	}
	.tabs button:first-child {
		flex: 1.15;
	}
	.tabs button[aria-selected='true'] {
		font-weight: 600;
		box-shadow: inset 0 2px 4px #170b0638;
		background: var(--theme-surface-3);
	}
	.address {
		padding: 14px 0 20px;
		border-bottom: 1px solid var(--theme-border);
		margin-bottom: 20px;
		color: var(--theme-text-2);
		font-size: 14px;
		line-height: 20px;
	}
	.address div {
		flex: 1;
		overflow-wrap: anywhere;
	}
	.address strong,
	.address :global(.entity-street-address) {
		font-size: 16px;
		line-height: 22px;
		color: var(--theme-text);
		font-weight: 600;
	}
	.address :global(.entity-street-address + strong) {
		display: none;
	}
	.address p {
		margin-top: 4px;
	}
	.address > :global(span:first-child) {
		align-self: flex-start;
		color: var(--theme-accent-text);
	}
	.address a,
	.address button {
		width: 32px;
		height: 32px;
		display: grid;
		place-items: center;
	}
	.extra {
		margin-top: 16px;
		border-top: 1px solid var(--theme-border);
		padding-top: 16px;
	}
	.extra a {
		justify-content: space-between;
		padding-block: 10px;
	}
	.extra p,
	[role='status'],
	[role='alert'] {
		margin-block: 12px;
		color: var(--theme-text-2);
	}
	.photos {
		margin-top: 18px;
	}
	.photos :global(figure img) {
		width: 100%;
		height: auto;
		border-radius: 16px;
	}
	.photos:has(:global(figure)) .no-photo {
		display: none;
	}
	.no-photo {
		display: grid;
		gap: 8px;
		justify-items: center;
		padding: 32px 12px;
		text-align: center;
	}
	.no-photo p {
		font-size: 14px;
		color: var(--theme-text-2);
	}
	dialog {
		width: min(100%, 390px);
		margin: auto;
		padding: 24px;
	}
	dialog::backdrop {
		background: #0005;
	}
	dialog header {
		justify-content: space-between;
		margin-bottom: 16px;
	}
	.more-list {
		background: var(--theme-surface-2);
		border-radius: 16px;
		padding-inline: 16px;
	}
	.more-list > * {
		width: 100%;
		min-height: 52px;
		gap: 12px;
	}
	.more-list > * + * {
		border-top: 1px solid var(--theme-border);
	}
	.more-list :global(span:last-child) {
		margin-left: auto;
	}
	.history {
		margin-top: 16px;
	}
	@media (hover: hover) {
		.actions > *:hover,
		.tabs button:hover,
		.circle:hover,
		.more-list > *:hover {
			filter: brightness(0.95);
		}
	}
	@media (max-width: 1023px) {
		.building-sheet {
			width: 360px;
		}
	}
	@media (max-width: 639px) {
		.credits {
			display: block;
			pointer-events: auto;
			margin-bottom: 4px;
			text-align: center;
			background: #ffffffd9;
			color: #51413e;
			font-size: clamp(10px, 3vw, 12px);
			line-height: 16px;
			padding-inline: 4px;
			border-radius: 8px;
			align-self: center;
			max-width: 100%;
		}
		.building-sheet {
			width: 100%;
			height: 568px;
			max-height: calc(100% - 96px);
			flex: none;
			border-radius: 24px 24px 0 0;
			padding-top: 0;
			box-shadow: 0 -4px 20px #170b060a;
		}
		.building-sheet.expanded {
			height: 628px;
		}
		.building-sheet.collapsed {
			height: auto;
			padding-bottom: 12px;
		}
		.handle {
			display: grid;
			place-items: start center;
			width: 100%;
			height: 24px;
			padding-top: 8px;
			touch-action: none;
		}
		.handle::before {
			content: '';
			height: 4px;
			width: 36px;
			background: var(--theme-border-strong);
			border-radius: 4px;
		}
		.back,
		.actions .wide-share {
			display: none;
		}
		.circle.share {
			display: grid;
		}
		.controls {
			flex-direction: column;
		}
		.actions > * {
			flex-direction: row;
			height: 40px;
			font-size: 14px;
			font-weight: 600;
			border-radius: 999px;
			background: var(--theme-accent-soft);
		}
		.actions a {
			color: white;
			background: var(--theme-accent-fill);
		}
		.actions span,
		.actions a span {
			width: auto;
			height: auto;
			background: none;
		}
		.building-sheet:has(:global(.room-search input:focus)) {
			height: clamp(280px, 100% - 174px, 628px);
			max-height: calc(100% - 80px);
		}
		.building-sheet:has(:global(.room-search input:focus)) :is(.facts, .actions) {
			display: none;
		}
		dialog {
			width: 100%;
			max-width: none;
			margin: auto 0 0;
			border-radius: 24px 24px 0 0;
			padding-bottom: calc(24px + env(safe-area-inset-bottom, 0px));
		}
	}
	@media (max-width: 369px) {
		.building-sheet {
			padding-inline: 12px;
		}
		.actions > *,
		.tabs button,
		.facts {
			font-size: 13px;
		}
		.actions,
		.tabs {
			gap: 4px;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.tabs button {
			transition:
				box-shadow 0.16s ease,
				background 0.16s ease;
		}
	}
</style>

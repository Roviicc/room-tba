<script lang="ts">
	import { untrack } from 'svelte';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import PlacePicker from '#lib/components/map-tools/PlacePicker.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Notice from '#lib/components/ui/Notice.svelte';
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import SegmentedTabs from '#lib/components/ui/SegmentedTabs.svelte';
	import { CAMPUS_ROUTE_DISPLAY, OUT_OF_TOWN_ROUTES } from '#lib/constants/map/transit-display.js';
	import { getStopWalks, getTransitRoutes } from '#lib/functions/transit.remote.js';
	import { formatDuration } from '#lib/utils/campus/campus-route.js';
	import { getJeepStore, getMapStore, getUserLocation } from '#lib/utils/context.js';
	import { pointsBounds } from '#lib/utils/map/map-fit.js';
	import { roundedPoint } from '#lib/utils/nearby.js';
	import {
		awayStops,
		nearestStopIndex,
		routeDisplay,
		terminalIndex
	} from '#lib/utils/transit/transit-display.js';
	import { transitStopKey } from '#lib/utils/transit/transit-reports.js';
	import { transitRouteKind } from '#lib/utils/transit/transit-route-kind.js';
	import RouteBadge from './RouteBadge.svelte';

	/** Jeeps and buses: the ones closest to you, on campus, and out of town. */
	const jeeps = getJeepStore();
	const map = getMapStore();
	const userLocation = getUserLocation();

	const routes = $derived(await getTransitRoutes());
	const order = Object.keys(CAMPUS_ROUTE_DISPLAY);
	const campus = $derived(
		routes
			.filter((route) => transitRouteKind(route) === 'campus')
			.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
	);
	const listed = new Set(OUT_OF_TOWN_ROUTES.flatMap((entry) => [entry.id, entry.backId]));
	const away = $derived([
		...OUT_OF_TOWN_ROUTES.filter((entry) => routes.some((route) => route.id === entry.id)),
		// A route someone added since: still listed, under its own name.
		...routes
			.filter((route) => transitRouteKind(route) !== 'campus' && !listed.has(route.id))
			.map((route) => ({ id: route.id, title: route.name, detail: '' }))
	]);

	let choosing = $state(false);
	const from = $derived.by((): [number, number] | null =>
		jeeps.building ? [jeeps.building.lon, jeeps.building.lat] : userLocation.coords
	);
	const walks = $derived(from ? await getStopWalks(roundedPoint(from)) : {});
	const near = $derived.by(() => {
		if (!from) return [];
		return campus
			.flatMap((route) => {
				const terminal = terminalIndex(route, false);
				const stopIndex = terminal >= 0 ? terminal : nearestStopIndex(route, from);
				const stop = route.stops[stopIndex];
				return stop ? [{ route, stop, stopIndex, walk: walks[transitStopKey(stop)] }] : [];
			})
			.sort((a, b) => (a.walk ?? Infinity) - (b.walk ?? Infinity));
	});
	$effect(() => {
		jeeps.near = near.map(({ route, stopIndex }) => ({ routeId: route.id, stopIndex }));
	});

	const rows = $derived(
		jeeps.tab === 'near'
			? near.map(({ route, stop, walk }) => ({
					route,
					detail: walk === undefined ? stop.name : `${stop.name}, ${formatDuration(walk)} walk`
				}))
			: campus.map((route) => ({ route, detail: CAMPUS_ROUTE_DISPLAY[route.id]?.goes }))
	);

	// Each tab frames what it lists.
	const framed = $derived.by((): [number, number][] => {
		const stops =
			jeeps.tab === 'near'
				? near.map(({ stop }) => stop)
				: jeeps.tab === 'away'
					? awayStops(routes)
					: campus.flatMap((route) => route.stops);
		const points = stops.map((stop): [number, number] => [stop.lon, stop.lat]);
		return jeeps.tab === 'near' && from && points.length > 0 ? [...points, from] : points;
	});
	const framedKey = $derived(JSON.stringify(framed.map((at) => at.map((n) => n.toFixed(4)))));
	$effect(() => {
		void framedKey;
		if (!map.getRawInstance()) return;
		const bounds = pointsBounds(untrack(() => framed));
		if (bounds) untrack(() => map.fitBounds(bounds, { maxZoom: 16.5 }));
	});
</script>

{#snippet row(id: string, title: string, detail?: string, route?: (typeof routes)[number])}
	<Row {title} {detail}>
		{#snippet icon()}
			{#if route}<RouteBadge {route} line />{:else}<DesignIcon name="jeepney" size={22} />{/if}
		{/snippet}
		{#snippet trailing()}
			<Button
				kind="soft"
				size="small"
				aria-label={`View ${title}${route ? '' : `, ${detail}`}`}
				href={`/map/transit/${encodeURIComponent(id)}`}
			>
				View
			</Button>
		{/snippet}
	</Row>
{/snippet}

<PanelHeader
	title={choosing ? 'Start from' : 'Jeepneys and buses'}
	onback={choosing ? () => (choosing = false) : undefined}
	onclose="/map"
/>
{#if choosing}
	<PlacePicker
		all
		onpick={(place) => {
			jeeps.building = place;
			choosing = false;
		}}
	/>
{:else}
	<SegmentedTabs
		label="Which routes"
		tabs={[
			{ id: 'near', label: 'Near you' },
			{ id: 'campus', label: 'On campus' },
			{ id: 'away', label: 'Out of town' }
		]}
		active={jeeps.tab}
		onselect={(id) => (jeeps.tab = id as typeof jeeps.tab)}
	/>
	{#if jeeps.tab === 'near' && !from}
		<p>Turn on location to see the closest stops, or start from a building.</p>
		<div class="grid" data-sheet-peek-end>
			<Button onclick={() => userLocation.requestLocation()}>
				{#snippet icon()}<DesignIcon name="locate" />{/snippet}
				Turn on location
			</Button>
			<Button kind="secondary" onclick={() => (choosing = true)}>
				{#snippet icon()}<DesignIcon name="building" />{/snippet}
				Choose a building
			</Button>
		</div>
	{:else}
		{#if jeeps.tab === 'near' && jeeps.building}
			<p>
				From {jeeps.building.name}.
				<button type="button" onclick={() => (choosing = true)}>Change</button>
			</p>
		{/if}
		<ul data-sheet-peek-end>
			{#if jeeps.tab === 'away'}
				{#each away as entry (entry.id)}{@render row(entry.id, entry.title, entry.detail)}{/each}
			{:else}
				{#each rows as { route, detail } (route.id)}
					{@render row(route.id, routeDisplay(route).title, detail, route)}
				{/each}
			{/if}
		</ul>
		{#if jeeps.tab === 'away'}
			<Notice
				icon="info"
				title="Boarding at Olivarez or the Junction?"
				detail="Ride a Kaliwa or Kanan jeep to get there from campus."
			/>
		{:else}
			<p>Every campus jeep: ₱14 regular, ₱12 student, PWD or senior</p>
		{/if}
		<div class="grid">
			<Button kind="secondary" href="/api/transit-map" target="_blank">
				{#snippet icon()}<DesignIcon name="external" />{/snippet}
				Printable jeep map
			</Button>
		</div>
	{/if}
{/if}

<style>
	.grid {
		display: grid;
		gap: 0.5rem;
	}

	p {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	p button {
		color: var(--theme-accent-text);
		font-weight: 600;
		text-decoration: underline;
		cursor: pointer;
	}
</style>

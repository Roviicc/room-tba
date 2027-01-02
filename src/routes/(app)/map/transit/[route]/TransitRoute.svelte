<script lang="ts">
	import { onMount } from 'svelte';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Notice from '#lib/components/ui/Notice.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import SegmentedTabs from '#lib/components/ui/SegmentedTabs.svelte';
	import {
		JEEPNEY_RIDING_NOTES,
		type JeepneyRoute,
		type JeepneyStop,
		type ResolvedRouteGeometry,
		ROUTE_BOARDING_NOTES,
		ROUTE_END_BOARDS,
		routeSchedule,
		TOWN_JEEPNEY_RIDING_NOTES,
		TRANSIT_DATA_CREDIT
	} from '#lib/constants/map/jeepney-routes.js';
	import { CAMPUS_ROUTE_DISPLAY, ROUTE_STOP_NOTES } from '#lib/constants/map/transit-display.js';
	import { getRouteReports } from '#lib/functions/transit.remote.js';
	import { formatDuration } from '#lib/utils/campus/campus-route.js';
	import { copyTextToClipboard } from '#lib/utils/clipboard.js';
	import { getJeepStore, getToast } from '#lib/utils/context.js';
	import { orientRoute, routeDirections } from '#lib/utils/transit/transit-direction.js';
	import {
		nearestStopIndex,
		outOfTown,
		routeDisplay,
		terminalIndex
	} from '#lib/utils/transit/transit-display.js';
	import { routeReportLine, transitStopKey } from '#lib/utils/transit/transit-reports.js';
	import {
		distinctStopCount,
		routeFareInfo,
		transitRouteKind
	} from '#lib/utils/transit/transit-route-kind.js';
	import { routeScheduleSummary } from '#lib/utils/transit/transit-schedule.js';
	import RouteBadge from '../RouteBadge.svelte';
	import StopLine from '../StopLine.svelte';
	import TransitSignboard from '../TransitSignboard.svelte';

	type Props = {
		/** As listed, whichever way the rider goes. */
		route: JeepneyRoute & { geometry: ResolvedRouteGeometry };
		reversed?: boolean;
		/** The list of every stop, in place of the overview. */
		allStops?: boolean;
		ontab?: (id: string) => void;
		coords?: [number, number] | null;
		/** Walking seconds to stops, by stop key. */
		walks?: Record<string, number>;
	};

	let {
		route: listed,
		reversed = false,
		allStops = false,
		ontab = () => {},
		coords = null,
		walks = {}
	}: Props = $props();

	const jeeps = getJeepStore();
	const toast = getToast();

	// In the direction the rider picked, so the stops match the map.
	const route = $derived({ ...orientRoute(listed, reversed), geometry: listed.geometry });
	const look = $derived(routeDisplay(route));
	const campus = $derived(CAMPUS_ROUTE_DISPLAY[route.id]);
	const kind = $derived(transitRouteKind(route));
	const stopCount = $derived(distinctStopCount(route));

	const query = $derived(reversed ? 'dir=reverse' : '');
	const routePath = $derived(`/map/transit/${encodeURIComponent(route.id)}`);
	const routeHref = $derived(query ? `${routePath}?${query}` : routePath);
	const stopsHref = $derived(`${routePath}?${[query, 'view=stops'].filter(Boolean).join('&')}`);
	/** Stop pages are numbered the way the route is listed. */
	const stopHref = $derived(
		(index: number) =>
			`${routePath}/${reversed ? route.stops.length - index : index + 1}${query && `?${query}`}`
	);
	const directionsHref = (stop: JeepneyStop) =>
		`/map/directions?${new URLSearchParams({ to: `${stop.lat},${stop.lon}`, name: stop.name })}`;

	// Two ways: one route ridden backwards, or a bus and the bus back.
	const directions = $derived(routeDirections(route.id));
	const pair = $derived.by(() => {
		const entry = outOfTown(route.id);
		return entry?.backId ? { id: entry.id, backId: entry.backId } : null;
	});
	const tabs = $derived(
		directions
			? [
					{ id: 'forward', label: directions.forward.label },
					{ id: 'reverse', label: directions.reverse.label }
				]
			: pair
				? [
						{ id: pair.id, label: 'From UPLB' },
						{ id: pair.backId, label: 'Back to UPLB' }
					]
				: []
	);
	const activeTab = $derived(directions ? (reversed ? 'reverse' : 'forward') : route.id);
	const way = $derived(directions ? directions[reversed ? 'reverse' : 'forward'] : null);

	// Where to get on: the closest stop, or the terminal when jeeps fill up
	// there. Rides out of town leave from their first stop.
	const terminal = $derived(terminalIndex(route, reversed));
	const atStart = $derived(kind !== 'campus' || terminal >= 0);
	const boardIndex = $derived(
		atStart || !coords ? Math.max(0, terminal) : nearestStopIndex(route, coords)
	);
	const boardStop = $derived(route.stops[boardIndex] ?? null);
	const walk = $derived(boardStop ? walks[transitStopKey(boardStop)] : undefined);
	const walkText = $derived(walk === undefined ? null : `${formatDuration(walk)} walk`);
	const boardDetail = $derived(
		[atStart || !coords ? 'Where it starts' : 'Your nearest stop', walkText]
			.filter(Boolean)
			.join(', ')
	);
	$effect(() => {
		jeeps.near = [{ routeId: route.id, stopIndex: boardIndex }];
	});

	const fare = $derived(routeFareInfo(route));
	const fareText = $derived.by(() => {
		switch (fare.kind) {
			case 'ticketed':
				return fare.ticketing.price
					? `₱${fare.ticketing.price} on ${fare.ticketing.operator}’s site, checked ${fare.ticketing.priceCheckedOn}`
					: `See the fare on ${fare.ticketing.operator}’s site`;
			case 'fixed':
				return `₱${fare.fare.regular} regular, ₱${fare.fare.discounted} student, PWD or senior`;
			case 'end-to-end':
				return `₱${fare.fare.regular} the whole way, ₱${fare.fare.discounted} student, PWD or senior`;
			case 'distance':
				return `From ₱${fare.minimum.regular}, or ₱${fare.minimum.discounted} student, PWD or senior`;
			default:
				return fare.note;
		}
	});

	const timetable = $derived(routeSchedule(route.id));
	const schedule = $derived(routeScheduleSummary(route.id));
	const endBoards = $derived(ROUTE_END_BOARDS[route.id] ?? []);
	const ridingNotes = $derived(
		kind === 'campus' ? JEEPNEY_RIDING_NOTES : kind === 'town' ? TOWN_JEEPNEY_RIDING_NOTES : []
	);

	async function copyLink() {
		try {
			await copyTextToClipboard(new URL(routeHref, location.origin).href);
			toast.show('Link copied', 'success');
		} catch {
			toast.show("Couldn't copy the link. Try again.", 'error');
		}
	}

	onMount(() => {
		const poll = setInterval(() => void getRouteReports(listed.id).refresh(), 60_000);
		return () => clearInterval(poll);
	});
</script>

<header>
	{#if campus}<RouteBadge {route} line />{/if}
	<h2>
		{allStops ? `${way?.label ?? look.title}, ${stopCount} stops` : look.title}
	</h2>
	<a href="/map" aria-label="Close">
		<DesignIcon name="close" size={24} />
	</a>
</header>

{#if allStops}
	{#if ROUTE_STOP_NOTES[route.id]}
		<Notice icon="info" detail={ROUTE_STOP_NOTES[route.id]} />
	{/if}
	<StopLine
		{route}
		marked={coords && !atStart ? { index: boardIndex, note: walkText ?? 'Nearest' } : null}
		href={stopHref}
	/>
	<Button kind="secondary" href={routeHref}>
		{#snippet icon()}<DesignIcon name="back" />{/snippet}
		Back to {look.title}
	</Button>
{:else}
	{#if tabs.length > 0}
		<SegmentedTabs label="Direction" {tabs} active={activeTab} onselect={ontab} />
	{/if}
	{#if campus?.notice}
		<Notice icon="info" title={campus.notice.title} detail={campus.notice.detail} />
	{:else if way}
		<p>{way.summary}</p>
	{:else if kind !== 'campus' && ROUTE_BOARDING_NOTES[route.id]}
		<Notice icon="info" title="Where to board" detail={ROUTE_BOARDING_NOTES[route.id]} />
	{/if}
	{#if timetable?.departures?.length}
		<section aria-labelledby="route-times">
			<h3 id="route-times">Leaves {timetable.days}</h3>
			<ul class="times">
				{#each timetable.departures as time (time)}<li>{time}</li>{/each}
			</ul>
		</section>
	{/if}
	{#if boardStop}
		<ul>
			<Row title={boardStop.name} detail={boardDetail}>
				{#snippet icon()}<DesignIcon name="walk" size={22} />{/snippet}
			</Row>
		</ul>
	{/if}
	<p>{fareText}</p>
	<div class="pair" data-sheet-peek-end>
		{#if fare.kind === 'ticketed'}
			<Button href={fare.ticketing.url} target="_blank">
				{#snippet icon()}<DesignIcon name="external" />{/snippet}
				Book on {fare.ticketing.operator}
			</Button>
		{/if}
		{#if boardStop}
			<Button
				kind={fare.kind === 'ticketed' ? 'secondary' : 'primary'}
				href={directionsHref(boardStop)}
			>
				{#snippet icon()}<DesignIcon name="directions" />{/snippet}
				{terminal >= 0 ? 'Go to terminal' : 'Go to stop'}
			</Button>
		{/if}
		{#if fare.kind !== 'ticketed'}
			<Button kind="secondary" href={stopsHref}>
				{#snippet icon()}<DesignIcon name="list" />{/snippet}
				{stopCount} stops
			</Button>
		{/if}
	</div>

	<section aria-labelledby="route-more">
		<h3 id="route-more">Good to know</h3>
		<ul>
			<svelte:boundary>
				{#snippet pending()}{/snippet}
				{#snippet failed()}{/snippet}
				{@const data = await getRouteReports(route.id)}
				{@const line = routeReportLine(data.reports, route.stops, data.now)}
				<Row title={line.last} detail={line.frequency ?? undefined} quiet>
					{#snippet icon()}<DesignIcon name="jeepney" size={22} />{/snippet}
				</Row>
			</svelte:boundary>
			{#if schedule && !timetable?.departures?.length}
				<Row title={schedule.hours} detail={schedule.note ?? undefined} quiet>
					{#snippet icon()}<DesignIcon name="clock" size={22} />{/snippet}
				</Row>
			{:else if schedule?.note}
				<Row title={schedule.note} quiet>
					{#snippet icon()}<DesignIcon name="clock" size={22} />{/snippet}
				</Row>
			{/if}
			{#if terminal >= 0 && ROUTE_BOARDING_NOTES[route.id]}
				<Row title={ROUTE_BOARDING_NOTES[route.id] ?? ''} quiet>
					{#snippet icon()}<DesignIcon name="pin" size={22} />{/snippet}
				</Row>
			{/if}
			{#if fare.kind !== 'ticketed' && fare.kind !== 'unverified'}
				<Row title={fare.note} quiet>
					{#snippet icon()}<DesignIcon name="info" size={22} />{/snippet}
				</Row>
			{/if}
		</ul>
	</section>

	{#if endBoards.length > 0}
		<section aria-labelledby="route-ends">
			<h3 id="route-ends">What the sign says</h3>
			<ul>
				{#each endBoards as end (end.board)}
					<li class="board">
						<TransitSignboard lines={[end.board]} small />
						<span>{end.ends}</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<details>
		<summary>About this route</summary>
		<p>{route.description}</p>
		{#if route.directionNote}<p>{route.directionNote}</p>{/if}
		{#if route.geometry.caveat}<p>{route.geometry.caveat}</p>{/if}
		{#if ridingNotes.length > 0}
			<ul class="tips">
				{#each ridingNotes as note (note)}<li>{note}</li>{/each}
			</ul>
		{/if}
		{#if kind === 'campus'}<p>{TRANSIT_DATA_CREDIT}</p>{/if}
	</details>

	<div class="links">
		<Button kind="secondary" size="small" onclick={() => void copyLink()}>Copy link</Button>
		<Button kind="secondary" size="small" href="/api/transit-map" target="_blank">
			Printable map
		</Button>
	</div>
{/if}

<style>
	section {
		display: grid;
		gap: 0.5rem;
	}

	header {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}

	h2 {
		flex: 1;
		min-width: 0;
		font-size: 1.25rem;
		font-weight: 700;
		line-height: 1.25;
	}

	header a {
		display: grid;
		flex: none;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		margin: -0.625rem;
		border-radius: 50%;
	}

	header a:focus-visible,
	summary:focus-visible {
		outline: 3px solid var(--theme-focus);
	}

	h3,
	summary {
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
	}

	p,
	.board span,
	.tips {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	.times {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(5.5rem, 1fr));
		gap: 0.5rem;
	}

	.times li {
		padding: 0.625rem 0.5rem;
		border-radius: 0.5rem;
		background: var(--theme-soft);
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
		text-align: center;
	}

	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
		gap: 0.5rem;
	}

	.board {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 2.75rem;
	}

	summary {
		display: flex;
		align-items: center;
		min-height: 2.75rem;
		cursor: pointer;
	}

	details p + p,
	.tips {
		margin-top: 0.5rem;
	}

	.tips {
		padding-left: 1.125rem;
		list-style: disc;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
</style>

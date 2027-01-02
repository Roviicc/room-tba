<script lang="ts">
	import EntityStreetAddress from '#lib/components/entity/EntityStreetAddress.svelte';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Nearby from '#lib/components/place/Nearby.svelte';
	import PlaceFooter from '#lib/components/place/PlaceFooter.svelte';
	import PlaceHeader from '#lib/components/place/PlaceHeader.svelte';
	import PlacePhotos from '#lib/components/place/PlacePhotos.svelte';
	import { suggester } from '#lib/utils/suggest.js';
	import Button from '#lib/components/ui/Button.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import SegmentedTabs from '#lib/components/ui/SegmentedTabs.svelte';
	import { crFacilityLabel, sanitizeCrFacilities } from '#lib/constants/map/cr-facilities.js';
	import type { getBuildingById } from '#lib/functions/buildings.remote.js';
	import { getClassesByBuildingId } from '#lib/functions/classes.remote.js';
	import { getOrgsByBuildingId } from '#lib/functions/organizations.remote.js';
	import { getRoomsByBuildingId } from '#lib/functions/rooms.remote.js';
	import { getModalStore, getTermStore } from '#lib/utils/context.js';
	import { Clock } from '#lib/utils/clock.svelte.js';
	import {
		buildingFactsLine,
		countClassesNow,
		expandCampusAbbreviations
	} from '#lib/utils/place-facts.js';
	import { isDateWithinTerm } from '#lib/utils/term/term-calendar.js';
	import BuildingRooms from './BuildingRooms.svelte';

	interface Props {
		building: Awaited<ReturnType<typeof getBuildingById>>;
	}

	const { building }: Props = $props();

	const termStore = getTermStore();
	const modalStore = getModalStore();
	const clock = new Clock();

	type Tab = 'overview' | 'rooms' | 'photos';
	// Another building starts at its overview.
	let tab = $derived.by((): Tab => {
		void building.id;
		return 'overview';
	});

	const rooms = $derived(await getRoomsByBuildingId(building.id));
	const classes = $derived(
		termStore.activeTermId === null
			? []
			: await getClassesByBuildingId({ termId: termStore.activeTermId, buildingId: building.id })
	);
	const orgs = $derived(await getOrgsByBuildingId(building.id));

	/** On a break nothing is on "now". */
	const inSession = $derived(
		termStore.activeTerm ? isDateWithinTerm(termStore.activeTerm, clock.now) : false
	);
	const label = $derived(
		building.buildingType === 'admin'
			? classes.length > 0
				? 'Administrative and class venue'
				: 'Administrative'
			: 'Class building'
	);
	const facts = $derived(
		buildingFactsLine({
			roomCount: rooms.length,
			classesNow:
				classes.length > 0 && inSession
					? countClassesNow(
							classes.map((row) => row.schedule),
							clock.now
						)
					: null,
			classesThisTerm: classes.length
		})
	);
	const comfortRooms = $derived(sanitizeCrFacilities(building.crFacilities));
	const edit = $derived({
		id: building.id,
		version: building.version,
		buildingName: building.buildingName,
		directions: building.directions ?? ''
	});
	const suggest = suggester();
	const ask = (kind: 'photo' | 'comfort') =>
		suggest({
			kind,
			entityType: 'building',
			id: building.id,
			version: building.version,
			name: building.buildingName,
			imageUrl: building.imageUrl
		});
</script>

{#snippet photos(layout: 'strip' | 'grid')}
	<PlacePhotos
		kind="building"
		{layout}
		showEmpty
		onsuggest={() => ask('photo')}
		imageUrl={building.imageUrl}
		name={building.buildingName}
		lat={building.lat}
		lon={building.lon}
		panoId={building.streetViewPanoId}
		captured={building.streetViewCaptured}
	/>
{/snippet}

<PlaceHeader
	title={building.buildingName}
	{label}
	{facts}
	at={building}
	to={`building:${building.id}`}
/>
<div class="building-tabs">
	<SegmentedTabs
		tabs={[
			{ id: 'overview', label: 'Overview' },
			{ id: 'rooms', label: 'Rooms' },
			{ id: 'photos', label: 'Photos' }
		]}
		active={tab}
		onselect={(id) => (tab = id as Tab)}
	/>
</div>

{#if tab === 'rooms'}
	<BuildingRooms
		{rooms}
		classes={classes.length > 0 && inSession ? classes : null}
		now={clock.now}
	/>
{:else if tab === 'photos'}
	{@render photos('grid')}
{:else}
	<div data-sheet-peek-end>{@render photos('strip')}</div>
	<section aria-labelledby="building-how-to-find">
		<h3 id="building-how-to-find">How to find it</h3>
		<p>
			{building.directions ? expandCampusAbbreviations(building.directions) : 'No directions yet.'}
		</p>
	</section>
	<EntityStreetAddress lat={building.lat} lon={building.lon} />
	{#if building.lat !== null && building.lon !== null}
		<div class="three-d">
			<svg viewBox="0 0 112 84" aria-hidden="true">
				<!-- Three floors, one drawn above the other. -->
				{#each [0, 1, 2] as floor (floor)}
					<g transform={`translate(0 ${-13 * floor})`}>
						<path class="left" d="M20 50 56 66v10L20 60Z" />
						<path class="right" d="M92 50 56 66v10l36-16Z" />
						<path class="top" d="M56 34 92 50 56 66 20 50Z" />
					</g>
				{/each}
			</svg>
			<div>
				<h3>See it in 3D</h3>
				<p>See each floor and where its rooms are.</p>
			</div>
			<Button
				kind="soft"
				size="small"
				aria-label={`Open ${building.buildingName} in 3D`}
				href={`/map/buildings/${building.id}/3d`}
			>
				Open
			</Button>
		</div>
	{/if}
	{#if comfortRooms.length === 0}
		<ul>
			<Row title="Comfort rooms" detail="Nothing listed yet">
				{#snippet icon()}<DesignIcon name="info" size={22} />{/snippet}
				{#snippet trailing()}
					<Button
						kind="soft"
						size="small"
						aria-label="Add what’s in the comfort rooms"
						onclick={() => ask('comfort')}
					>
						Add
					</Button>
				{/snippet}
			</Row>
		</ul>
	{:else}
		<section aria-label="Comfort rooms">
			<h3>Comfort rooms</h3>
			<ul class="facilities">
				{#each comfortRooms as slug (slug)}<li>{crFacilityLabel(slug)}</li>{/each}
			</ul>
		</section>
	{/if}
	{#if orgs.length > 0}
		<section aria-label="Offices here">
			<h3>Offices here</h3>
			<ul>
				{#each orgs as org (org.id)}
					<Row title={org.name} href={`/map/organizations/${org.id}`}>
						{#snippet icon()}<DesignIcon name="office" size={22} />{/snippet}
					</Row>
				{/each}
			</ul>
		</section>
	{/if}
	<Nearby at={building} self={`/map/buildings/${building.id}`} />
	<PlaceFooter
		type="building"
		name={building.buildingName}
		{edit}
		updatedAt={building.updatedAt}
		lastEditedBy={building.lastEditedBy}
		at={building}
	/>
{/if}

<style>
	.three-d p {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	.three-d {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.625rem;
		border: 1px solid var(--theme-line);
		border-radius: var(--radius-xl);
	}

	.three-d svg {
		flex-shrink: 0;
		width: 7rem;
		height: 5.25rem;
		border-radius: 0.5rem;
		background: var(--theme-soft);
	}

	.three-d > div {
		flex: 1;
		min-width: 0;
	}

	.three-d path {
		fill: var(--theme-pin-class);
		stroke: var(--theme-pin-ring);
		stroke-width: 1;
		stroke-linejoin: round;
	}

	.three-d .left {
		fill: color-mix(in srgb, var(--theme-pin-class) 82%, black);
	}

	.three-d .right {
		fill: color-mix(in srgb, var(--theme-pin-class) 68%, black);
	}

	.building-tabs {
		position: sticky;
		top: var(--place-header-h, 6.5rem);
		z-index: 3;
		margin-inline: calc(-1 * var(--sheet-pad, 1rem));
		padding-inline: var(--sheet-pad, 1rem);
		background: var(--theme-surface);
	}

	/* Landscape phones leave too little height to pin the tabs. */
	@media (max-height: 480px) {
		.building-tabs {
			position: static;
		}
	}

	section {
		display: flex;
		flex-direction: column;
		gap: 0.375rem;
	}

	h3 {
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.3;
	}

	section > p {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	.facilities {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
	}

	.facilities li {
		padding: 0.8125rem 0.875rem;
		border: 1px solid var(--theme-line);
		border-radius: var(--radius-full);
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
	}
</style>

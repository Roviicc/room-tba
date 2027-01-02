<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Notice from '#lib/components/ui/Notice.svelte';
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';
	import { CAMPUS_DEFAULT_CAMERA } from '#lib/constants/map/terrain.js';
	import type { MeasureLeg } from '#lib/stores/new/map/map-stores.svelte.js';
	import { formatDistance, formatDuration } from '#lib/utils/campus/campus-route.js';
	import { getMapStore, getMeasureRouteStore, getUserLocation } from '#lib/utils/context.js';
	import PlacePicker from './PlacePicker.svelte';

	let { onclose }: { onclose: () => void } = $props();

	const measure = getMeasureRouteStore();
	const map = getMapStore();
	const userLocation = getUserLocation();
	const phone = new MediaQuery('max-width: 47.99rem');
	const MODES = [
		{ id: 'walk', label: 'Walk', icon: 'walk' },
		{ id: 'cycle', label: 'Cycle', icon: 'bike' },
		{ id: 'drive', label: 'Car', icon: 'car' }
	] as const;

	const points = $derived(measure.waypoints);
	const legs = $derived(measure.summaries[measure.mode]);
	const selected = $derived(measure.selected);
	const pointName = (index: number) => points[index]?.label || `Point ${index + 1}`;

	/** A mode has a total only when every leg can be travelled that way. */
	function total(legs: MeasureLeg[]) {
		let seconds = 0;
		let meters = 0;
		for (const leg of legs) {
			if (!leg) return null;
			seconds += leg.seconds;
			meters += leg.meters;
		}
		return legs.length > 0 ? { seconds, meters } : null;
	}
	const walked = $derived(total(legs) ?? total(measure.summaries.walk));
	const brokenLeg = $derived(legs.findIndex((leg) => leg === null));

	let picking = $state(false);
	let waiting = $state(false);
	function addMe() {
		const coords = userLocation.coords;
		if (coords) {
			waiting = false;
			measure.addWaypoint(coords[1], coords[0], 'Your location');
			return;
		}
		waiting = true;
		userLocation.requestLocation();
	}
	$effect(() => {
		if (waiting && userLocation.coords) addMe();
	});

	const around = $derived.by(() => {
		if (selected === null) return '';
		const before = legs[selected - 1];
		const after = legs[selected];
		const text = [
			before && `${formatDuration(before.seconds)} from point ${selected}`,
			after && `${formatDuration(after.seconds)} to point ${selected + 2}`
		]
			.filter(Boolean)
			.join(', ');
		return text && text[0]?.toUpperCase() + text.slice(1);
	});
</script>

{#snippet addFrom()}
	<div class="pair">
		<Button onclick={() => (picking = true)}>
			{#snippet icon()}<DesignIcon name="building" />{/snippet}
			Add a building
		</Button>
		<Button kind="secondary" onclick={addMe}>
			{#snippet icon()}<DesignIcon name="locate" />{/snippet}
			My location
		</Button>
	</div>
{/snippet}

{#if picking}
	<PanelHeader title="Add a building" onback={() => (picking = false)} {onclose} />
	<PlacePicker
		onpick={(place) => {
			picking = false;
			measure.addWaypoint(place.lat, place.lon, place.name);
		}}
	/>
{:else if measure.outside}
	<PanelHeader title="No campus paths here" {onclose} />
	<p>Room TBA only knows the walkways on and around campus. Choose a point closer in.</p>
	<Button
		onclick={() => {
			measure.undo();
			map.flyTo({
				center: CAMPUS_DEFAULT_CAMERA.center,
				zoom: CAMPUS_DEFAULT_CAMERA.zoom
			});
		}}
	>
		{#snippet icon()}<DesignIcon name="locate" />{/snippet}
		Back to campus
	</Button>
{:else if selected !== null}
	<PanelHeader
		title={`Point ${selected + 1}${points[selected]?.label ? `, ${points[selected]?.label}` : ''}`}
		detail={measure.moving ? 'Tap the map where it should go' : around || undefined}
		onclose={() => measure.select(null)}
	/>
	<div class="pair">
		<Button
			kind="secondary"
			aria-pressed={measure.moving}
			onclick={() => (measure.moving = !measure.moving)}
		>
			{#snippet icon()}<DesignIcon name="edit" />{/snippet}
			{measure.moving ? 'Don’t move' : 'Move'}
		</Button>
		<Button kind="secondary" onclick={() => measure.removeWaypoint(selected)}>
			{#snippet icon()}<DesignIcon name="delete" />{/snippet}
			Remove
		</Button>
	</div>
	<Button onclick={() => measure.select(null)}>
		{#snippet icon()}<DesignIcon name="check" />{/snippet}
		Done
	</Button>
{:else if points.length < 2}
	<PanelHeader title="Measure a route" {onclose} />
	<p>
		{points.length === 0
			? 'Tap the map to add your first point, or choose one here.'
			: `Starting at ${pointName(0)}. Tap the map to add the next point.`}
	</p>
	{@render addFrom()}
{:else}
	<PanelHeader
		title={`${walked ? `${formatDistance(walked.meters)}, ` : ''}${points.length} points`}
		{onclose}
	/>
	{#if measure.loadFailed}
		<Notice
			icon="offline"
			title="Couldn’t load the campus paths"
			detail="Check your connection, then add a point again."
		/>
	{:else}
		<div class="modes" role="group" aria-label="How you go">
			{#each MODES as mode (mode.id)}
				{@const sum = total(measure.summaries[mode.id])}
				<button
					type="button"
					aria-pressed={measure.mode === mode.id}
					onclick={() => measure.setMode(mode.id)}
				>
					<DesignIcon name={mode.icon} />
					<strong>{sum ? formatDuration(sum.seconds) : 'No route'}</strong>
					<span>{mode.label}</span>
				</button>
			{/each}
		</div>
		{#if brokenLeg >= 0}
			<Notice
				warn
				icon={measure.mode === 'drive' ? 'car' : 'bike'}
				title={`${measure.mode === 'drive' ? 'Cars' : 'Bikes'} can’t get from point ${brokenLeg + 1} to ${brokenLeg + 2}`}
				detail={`Try walking${measure.mode === 'drive' ? ' or cycling' : ''}, or move point ${brokenLeg + 2}.`}
			/>
		{:else}
			<ol>
				{#if !phone.current}
					<li>
						<span class="number">1</span>
						<div>
							<strong>{pointName(0)}</strong>
							<p>Start</p>
						</div>
					</li>
				{/if}
				{#each legs as leg, i (i)}
					{#if leg}
						<li>
							{#if !phone.current}<span class="number">{i + 2}</span>{/if}
							<div>
								<strong>
									{phone.current ? `${i + 1} to ${i + 2}, ` : ''}{pointName(i + 1)}
								</strong>
								<p>
									{formatDistance(leg.meters)}{phone.current ? '' : ` from point ${i + 1}`}
								</p>
							</div>
							<strong>{formatDuration(leg.seconds)}</strong>
						</li>
					{/if}
				{/each}
			</ol>
		{/if}
	{/if}
	<div class="pair">
		<Button kind="secondary" onclick={measure.undo}>
			{#snippet icon()}<DesignIcon name="undo" />{/snippet}
			Undo
		</Button>
		<Button kind="secondary" onclick={measure.clear}>
			{#snippet icon()}<DesignIcon name="delete" />{/snippet}
			Start over
		</Button>
	</div>
{/if}

<style>
	p {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	strong {
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
	}

	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}

	.modes {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.5rem;
	}

	.modes button {
		display: grid;
		justify-items: center;
		gap: 0.125rem;
		padding: 0.5rem 0.375rem;
		border: 1px solid var(--theme-line);
		border-radius: var(--radius-xl);
		outline: 0 solid var(--theme-accent-text);
		cursor: pointer;
	}

	.modes span {
		color: var(--theme-text-muted);
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1.3;
	}

	.modes button[aria-pressed='true'] {
		border-color: var(--theme-accent-text);
		background: var(--theme-accent-soft);
		box-shadow: inset 0 0 0 1px var(--theme-accent-text);
		color: var(--theme-accent-text);
	}

	.modes button[aria-pressed='true'] span {
		color: inherit;
	}

	.modes button:focus-visible {
		outline: 3px solid var(--theme-focus);
		outline-offset: 2px;
	}

	ol li {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding-block: 0.5rem;
	}

	ol li:not(:last-child) {
		border-bottom: 1px solid var(--theme-line);
	}

	ol div {
		flex: 1;
		min-width: 0;
	}

	.number {
		display: grid;
		flex: none;
		place-items: center;
		width: 1.625rem;
		height: 1.625rem;
		border-radius: 50%;
		background: var(--theme-pin-class);
		color: var(--theme-on-pin-class);
		font-size: 0.8125rem;
		font-weight: 700;
	}
</style>

<script lang="ts">
	import { MAKILING_TRAILS } from '#lib/constants/map/makiling-trail.js';
	import {
		findTrailStop,
		formatHours,
		formatKm,
		formatMeters,
		getTrail,
		getTrailStops,
		getTrailSummary,
		stationLabel
	} from '#lib/utils/makiling-trail.js';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Notice from '#lib/components/ui/Notice.svelte';
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import TrailElevationProfile from './TrailElevationProfile.svelte';
	import TrailShare from './TrailShare.svelte';

	const { trailId, stopId }: { trailId: string; stopId: string | null } = $props();

	const trail = $derived(getTrail(trailId));
	const summary = $derived(getTrailSummary(trail.id));
	const stops = $derived(getTrailStops(trail.id));
	const stop = $derived(findTrailStop(stopId));
	const stopIndex = $derived(stop ? stops.findIndex((s) => s.id === stop.id) : -1);
	const prevStop = $derived(stopIndex > 0 ? stops[stopIndex - 1] : null);
	const nextStop = $derived(stopIndex >= 0 ? (stops[stopIndex + 1] ?? null) : null);

	const trailHref = (id: string) =>
		id === MAKILING_TRAILS[0]?.id ? '/map/trail' : `/map/trail?trail=${id}`;
	const trailhead = $derived(stops[0]);
	const directionsHref = (spot: { lat: number; lon: number }, name: string) =>
		`/map/directions?${new URLSearchParams({ to: `${spot.lat},${spot.lon}`, name })}`;
	const stopHref = (id: string) => `/map/trail?trail=${id}`;
</script>

{#snippet fact(label: string, value: string)}
	<div>
		<dt>{label}</dt>
		<dd>{value}</dd>
	</div>
{/snippet}

{#snippet closed()}
	{#if trail.closed}
		<Notice icon="info" warn title={trail.closed.text} />
		<p>
			Check <a href={trail.closed.href} target="_blank" rel="noreferrer">{trail.closed.label}</a> for
			the opening announcement.
		</p>
	{/if}
{/snippet}

{#snippet step(label: string, item: { id: string; name: string } | null)}
	<svelte:element
		this={item ? 'a' : 'span'}
		class="step"
		class:end={!item}
		href={item ? stopHref(item.id) : undefined}
		aria-label={item ? `${label}, ${item.name}` : undefined}
	>
		{#if label === 'Previous'}<DesignIcon name="back" />{/if}
		<span>
			<small>{label}</small>
			{item?.name ?? (label === 'Previous' ? 'First stop' : 'Last stop')}
		</span>
		{#if label === 'Next'}<DesignIcon name="back" />{/if}
	</svelte:element>
{/snippet}

{#if stop}
	{@const station = stationLabel(stop)}
	<PanelHeader
		title={stop.name}
		parent={{ label: trail.name, go: trailHref(trail.id) }}
		detail={station && !stop.name.includes(station) ? station : undefined}
		onclose="/map"
	/>
	<dl class="thirds">
		{@render fact('Elevation', formatMeters(stop.elevationMeters))}
		{@render fact(`From ${trail.startLabel}`, formatKm(stop.distanceMeters))}
		{@render fact('To Peak 2', formatKm(summary.lengthMeters - stop.distanceMeters))}
	</dl>
	<div class="pair" data-sheet-peek-end>
		{#if stop.placeName || stop.id === trailhead?.id}
			<Button href={directionsHref(stop, stop.placeName ?? stop.name)}>
				{#snippet icon()}<DesignIcon name="directions" />{/snippet}
				Directions
			</Button>
		{/if}
		<TrailShare label={stop.name} />
	</div>
	{#if stop.description}<p class="text">{stop.description}</p>{/if}
	{@render closed()}
	<nav aria-label="Stops along the trail">
		{@render step('Previous', prevStop)}
		{@render step('Next', nextStop)}
	</nav>
{:else}
	<PanelHeader title={trail.name} detail={trail.subtitle} onclose="/map" />
	<div class="track" role="group" aria-label="Trail">
		{#each MAKILING_TRAILS as item (item.id)}
			<a href={trailHref(item.id)} aria-current={item.id === trail.id ? 'true' : undefined}>
				{item.label}
			</a>
		{/each}
	</div>
	{@render closed()}
	<dl>
		{@render fact('Length', formatKm(summary.hikeMeters))}
		{@render fact('Elevation gain', formatMeters(summary.gainMeters))}
		{@render fact('Route type', trail.oneWay ? 'One way' : 'Out and back')}
		{@render fact('Est. time', trail.estTime ?? formatHours(summary.naismithHours))}
		{#if !trail.oneWay}{@render fact('Difficulty', summary.difficulty)}{/if}
	</dl>
	<div class="pair" data-sheet-peek-end>
		{#if trailhead}
			<Button href={directionsHref(trailhead, trailhead.placeName ?? trailhead.name)}>
				{#snippet icon()}<DesignIcon name="directions" />{/snippet}
				Go to the trailhead
			</Button>
		{/if}
		<TrailShare label={trail.name} />
	</div>
	<p>
		{#if trail.oneWay}
			The trail is {formatKm(summary.lengthMeters)} from {formatMeters(summary.startElevation)} at the
			trailhead to {formatMeters(summary.summitElevation)} at Peak 2. The time is from older guides (Pinoy
			Mountaineer, 2015).
		{:else}
			The trail is {formatKm(summary.lengthMeters)} each way, from {formatMeters(
				summary.startElevation
			)} at Station 1 to {formatMeters(summary.summitElevation)} at Peak 2. Time uses Naismith's rule
			(5 km per hour plus 1 hour per 600 m climbed). Mud and rest stops often add hours.
		{/if}
	</p>

	<section aria-labelledby="trail-profile">
		<h3 id="trail-profile">Elevation profile</h3>
		<TrailElevationProfile
			profile={summary.profile}
			{stops}
			selectedStopId={null}
			startLabel={trail.startLabel}
		/>
	</section>

	<section aria-labelledby="trail-before">
		<h3 id="trail-before">Before you go</h3>
		<ul class="brief">
			{#each trail.beforeYouGo as item (item.title)}
				<li><strong>{item.title}</strong>{item.body}</li>
			{/each}
		</ul>
		<p>
			{trail.source.text}
			<a href={trail.source.href} target="_blank" rel="noreferrer">{trail.source.label}</a>. Confirm
			with MCME before your hike. This map is for planning, not navigation.
		</p>
	</section>

	<section aria-labelledby="trail-stops">
		<h3 id="trail-stops">{stops.some((item) => item.station !== null) ? 'Stations' : 'Stops'}</h3>
		<ol>
			{#each stops as item (item.id)}
				<Row
					title={item.name}
					detail={`${formatKm(item.distanceMeters)} from ${trail.startLabel}, ${formatMeters(item.elevationMeters)}`}
					href={stopHref(item.id)}
				>
					{#snippet icon()}
						{#if item.station === null}
							<DesignIcon name="pin" size={22} />
						{:else}
							<span class="station">{item.station}</span>
						{/if}
					{/snippet}
				</Row>
			{/each}
		</ol>
	</section>

	<p class="source">
		Trail line and stations are from
		<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer"
			>© OpenStreetMap contributors</a
		> (ODbL). Elevations are from Terrain Tiles (Mapzen, AWS Open Data) and accurate to about 10 m.
	</p>
{/if}

<style>
	p,
	.brief li {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	p a {
		color: var(--theme-accent-text);
		text-decoration: underline;
	}

	.text {
		color: var(--theme-text);
		font-size: 1rem;
	}

	.source {
		font-size: 0.75rem;
	}

	dl {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(6.5rem, 1fr));
		gap: 0.75rem;
	}

	.thirds {
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}

	dt {
		color: var(--theme-text-muted);
		font-size: 0.75rem;
		line-height: 1.4;
	}

	dd {
		font-weight: 600;
		line-height: 1.3;
	}

	section {
		display: grid;
		gap: 0.5rem;
	}

	h3 {
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
	}

	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
		gap: 0.5rem;
	}

	.brief {
		display: grid;
		gap: 0.5rem;
	}

	strong {
		display: block;
		color: var(--theme-text);
		font-weight: 600;
	}

	.station {
		display: grid;
		place-items: center;
		width: 1.625rem;
		height: 1.625rem;
		border-radius: 50%;
		background: var(--theme-soft);
		color: var(--theme-text);
		font-size: 0.8125rem;
		font-weight: 600;
	}

	.track {
		display: flex;
		gap: 0.25rem;
		padding: 0.25rem;
		border-radius: var(--radius-2xl);
		background: var(--theme-soft);
	}

	.track a {
		flex: 1;
		padding-block: 0.8125rem;
		border-radius: 0.625rem;
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
		text-align: center;
	}

	.track a[aria-current] {
		background: var(--theme-surface);
		box-shadow: 0 1px 3px rgb(13 10 9 / 0.14);
		color: var(--theme-accent-text);
	}

	.track a:focus-visible,
	.step:focus-visible {
		outline: 3px solid var(--theme-focus);
		outline-offset: -3px;
	}

	nav {
		display: grid;
		grid-template-columns: 1fr 1fr;
		border: 1px solid var(--theme-line-strong);
		border-radius: var(--radius-xl);
	}

	.step {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
		min-height: 3.25rem;
		padding: 0.5rem 0.625rem;
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
	}

	.step + .step {
		justify-content: flex-end;
		border-left: 1px solid var(--theme-line-strong);
		text-align: right;
	}

	.step + .step > :global(:last-child) {
		rotate: 180deg;
	}

	.step.end {
		color: var(--theme-text-muted);
		font-weight: 400;
	}

	.step.end > :global([aria-hidden]) {
		display: none;
	}

	small {
		display: block;
		color: var(--theme-text-muted);
		font-size: 0.75rem;
		font-weight: 400;
	}
</style>

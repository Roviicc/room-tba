<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';
	import type { JeepneyRoute } from '#lib/constants/map/jeepney-routes.js';
	import { formatDuration } from '#lib/utils/campus/campus-route.js';
	import { copyTextToClipboard } from '#lib/utils/clipboard.js';
	import { getToast } from '#lib/utils/context.js';
	import { getGoogleMapsPinUrl, getGoogleStreetViewUrl } from '#lib/utils/google-maps-links.js';
	import { getTransitMapPath } from '#lib/utils/route/route-links.js';
	import {
		activeDirection,
		orientRoute,
		type RouteAtStop
	} from '#lib/utils/transit/transit-direction.js';
	import { routeDisplay } from '#lib/utils/transit/transit-display.js';
	import { distinctStopCount, isLoopRoute } from '#lib/utils/transit/transit-route-kind.js';
	import JeepStopReports from './JeepStopReports.svelte';

	type Props = {
		/** As listed, which is how stop pages are numbered. */
		route: JeepneyRoute;
		index: number;
		reversed?: boolean;
		/** Every route serving this kerb. */
		entries: RouteAtStop[];
		/** Walking seconds from the rider. */
		walk?: number;
	};

	let { route: listed, index: listedIndex, reversed = false, entries, walk }: Props = $props();
	const toast = getToast();

	// Oriented like the route page, so stop N here is pin N on the map.
	const route = $derived(orientRoute(listed, reversed));
	const index = $derived(reversed ? listed.stops.length - 1 - listedIndex : listedIndex);
	const stop = $derived(route.stops[index]);
	const query = $derived(reversed ? '?dir=reverse' : '');
	const routePath = $derived(`/map/transit/${encodeURIComponent(route.id)}`);

	const previous = $derived(route.stops[index - 1] ?? null);
	const next = $derived(route.stops[index + 1] ?? null);
	const stepHref = (by: number) =>
		`${routePath}/${listedIndex + 1 + (reversed ? -by : by)}${query}`;

	const position = $derived(
		[
			activeDirection(route.id, reversed)?.label ?? routeDisplay(route).title,
			next === null ? 'last stop' : `stop ${index + 1} of ${distinctStopCount(route)}`,
			walk !== undefined && `${formatDuration(walk)} walk`
		]
			.filter(Boolean)
			.join(', ')
	);
	// The open route first, so its button is the one under the thumb.
	const serving = $derived(
		entries.toSorted((a, b) => Number(b.route.id === route.id) - Number(a.route.id === route.id))
	);

	async function copyLink() {
		try {
			await copyTextToClipboard(location.href);
			toast.show('Link copied', 'success');
		} catch {
			toast.show("Couldn't copy the link. Try again.", 'error');
		}
	}
</script>

{#snippet step(label: string, name: string, href: string | null)}
	{@const text = label === 'Previous'}
	<svelte:element this={href ? 'a' : 'span'} class="step" class:end={!href} {href}>
		{#if text}<DesignIcon name="back" />{/if}
		<span><small>{label}</small>{name}</span>
		{#if !text}<DesignIcon name="back" />{/if}
	</svelte:element>
{/snippet}

<PanelHeader title={stop.name} detail={position} onclose={`${routePath}${query}`} />
<nav aria-label="Stops along the route">
	{@render step('Previous', previous?.name ?? 'First stop', previous && stepHref(-1))}
	{@render step(
		'Next',
		next?.name ?? (isLoopRoute(route) ? 'End of the loop' : 'Last stop'),
		next && stepHref(1)
	)}
</nav>

<JeepStopReports entries={serving} />

<div class="pair" data-sheet-peek-end>
	<Button
		aria-label={`Get directions to ${stop.name}`}
		href={`/map/directions?${new URLSearchParams({ to: `${stop.lat},${stop.lon}`, name: stop.name })}`}
	>
		{#snippet icon()}<DesignIcon name="directions" />{/snippet}
		Directions
	</Button>
	<Button
		kind="secondary"
		href={getGoogleStreetViewUrl(stop.lat, stop.lon)}
		target="_blank"
		aria-label={`Open ${stop.name} in Google Street View`}
	>
		{#snippet icon()}<DesignIcon name="external" />{/snippet}
		Street View
	</Button>
</div>

{#if stop.description}<p>{stop.description}</p>{/if}
<div class="links">
	<Button kind="secondary" size="small" onclick={() => void copyLink()}>Copy link</Button>
	<Button
		kind="secondary"
		size="small"
		href={getGoogleMapsPinUrl(stop.lat, stop.lon)}
		target="_blank"
		aria-label={`Open ${stop.name} in Google Maps`}
	>
		Google Maps
	</Button>
	<Button
		kind="secondary"
		size="small"
		href={getTransitMapPath({ lat: stop.lat, lon: stop.lon, name: stop.name })}
		target="_blank"
	>
		Printable map
	</Button>
</div>

<style>
	nav {
		display: grid;
		grid-template-columns: 1fr 1fr;
		border: 1px solid var(--theme-line-strong);
		border-radius: var(--radius-xl);
	}

	nav .step {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
		min-height: 3.25rem;
		padding: 0.5rem 0.625rem;
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
		text-align: left;
	}

	nav .step + .step {
		justify-content: flex-end;
		border-left: 1px solid var(--theme-line-strong);
		text-align: right;
	}

	nav .step + .step > :global(:last-child) {
		rotate: 180deg;
	}

	nav .end {
		color: var(--theme-text-muted);
		font-weight: 400;
	}

	nav .end > :global([aria-hidden]) {
		display: none;
	}

	nav .step:focus-visible {
		outline: 3px solid var(--theme-focus);
		outline-offset: -3px;
	}

	small {
		display: block;
		color: var(--theme-text-muted);
		font-size: 0.75rem;
		font-weight: 400;
	}

	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}

	p {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
</style>

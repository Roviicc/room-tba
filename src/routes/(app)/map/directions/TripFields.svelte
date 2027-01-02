<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import { debounce } from 'es-toolkit';
	import { MediaQuery } from 'svelte/reactivity';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Suggestions from '#lib/components/new/Suggestions.svelte';
	import type { TripEnd } from '#lib/stores/new/map/DirectionsStore.svelte.js';
	import { getDirectionsStore } from '#lib/utils/context.js';
	import { pointOfPage } from '#lib/utils/entity/page-point.js';
	import type { Trip } from './trip.svelte.js';

	/**
	 * From and To, in place of the search bar: type in either to find a place,
	 * swap the ends, and put stops in between in order.
	 */
	let { trip, height = $bindable(0) }: { trip: Trip; height?: number } = $props();

	const directions = getDirectionsStore();
	const phone = new MediaQuery('max-width: 47.99rem');

	/** The field being typed in, and what it says. */
	let editing = $state<TripEnd | null>(null);
	let draft = $state('');
	/** The same after a pause, to look up. */
	let text = $state('');
	const commit = debounce((value: string) => (text = value.trim()), 250);

	let stopInput = $state<HTMLInputElement | null>(null);
	// "Add stop" sits in the sheet below, so the new field takes focus itself.
	$effect(() => {
		if (directions.picking === 'via' && !directions.onMap) stopInput?.focus();
	});

	function begin(end: TripEnd) {
		directions.picking = end;
		editing = end;
		draft = '';
		text = '';
	}

	/** Leaving the field keeps it armed: the list below still fills it. */
	function leave() {
		editing = null;
		draft = '';
		commit.cancel();
	}

	function cancel() {
		(document.activeElement as HTMLElement | null)?.blur();
		leave();
		directions.stopPicking();
	}

	function choose({ href, value }: { href: string; value: string }) {
		const point = pointOfPage(href);
		const end = editing;
		if (!point || !end) return;
		cancel();
		void trip.set(end, { point, name: value });
	}

	function move(index: number, by: number) {
		const stops = [...trip.stops];
		const [stop] = stops.splice(index, 1);
		stops.splice(index + by, 0, stop);
		void trip.setStops(stops);
	}
</script>

{#snippet field(end: TripEnd, icon: string, name: string, value: string, empty: string)}
	<div class="row" class:armed={directions.picking === end} role="listitem">
		<span class="icon"><DesignIcon name={icon} /></span>
		<input
			type="text"
			role="searchbox"
			autocomplete="off"
			enterkeyhint="search"
			aria-label={name}
			placeholder={directions.picking === end ? 'Search a place' : empty}
			value={editing === end ? draft : value}
			{@attach (node) => {
				if (end === 'via') stopInput = node as HTMLInputElement;
			}}
			onfocus={() => begin(end)}
			onblur={leave}
			oninput={(event) => {
				draft = event.currentTarget.value;
				commit(draft);
			}}
			onkeydown={(event) => {
				if (event.key !== 'Escape') return;
				event.stopPropagation();
				cancel();
			}}
		/>
		{#if end === 'via'}
			<button type="button" class="tool" aria-label="Cancel adding a stop" onclick={cancel}>
				<DesignIcon name="close" size={18} />
			</button>
		{/if}
	</div>
{/snippet}

<div class="fields" class:searching={editing !== null && phone.current} bind:offsetHeight={height}>
	<div class="card">
		{#if editing !== null && phone.current}
			<button
				type="button"
				class="side-button"
				aria-label="Close search"
				onmousedown={(event) => event.preventDefault()}
				onclick={cancel}
			>
				<DesignIcon name="back" size={22} />
			</button>
		{/if}
		<div class="places" role="list" aria-label="The trip, in order">
			{@render field('from', 'locate', 'Starting point', trip.startName, 'Choose starting point')}
			{#each trip.stops as stop, index (`${stop.point}:${index}`)}
				<div class="row" role="listitem">
					<span class="icon"><DesignIcon name="pin" /></span>
					<span class="label">{stop.name}</span>
					<button
						type="button"
						class="tool"
						aria-label={`Move ${stop.name} up`}
						disabled={index === 0}
						onclick={() => move(index, -1)}
					>
						<ChevronUp size={18} aria-hidden="true" />
					</button>
					<button
						type="button"
						class="tool"
						aria-label={`Move ${stop.name} down`}
						disabled={index === trip.stops.length - 1}
						onclick={() => move(index, 1)}
					>
						<ChevronDown size={18} aria-hidden="true" />
					</button>
					<button
						type="button"
						class="tool"
						aria-label={`Remove stop ${stop.name}`}
						onclick={() => void trip.setStops(trip.stops.filter((_, i) => i !== index))}
					>
						<DesignIcon name="close" size={18} />
					</button>
				</div>
			{/each}
			{#if directions.picking === 'via'}
				{@render field('via', 'plus', 'Add a stop', '', 'Add a stop')}
			{/if}
			{@render field('to', 'pin', 'Destination', trip.destinationName, 'Choose where to go')}
		</div>
		<div class="side">
			<a class="side-button" href="/map" aria-label="Close directions">
				<DesignIcon name="close" size={22} />
			</a>
			<button
				type="button"
				class="side-button"
				aria-label="Swap start and destination"
				disabled={!trip.hasStart && !trip.hasDestination}
				onclick={() => void trip.swap()}
			>
				<DesignIcon name="swap" size={22} />
			</button>
		</div>
	</div>
	{#if editing !== null && (draft !== '' || phone.current)}
		<!-- Keeps the field's focus while a result is pressed. -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="results" onmousedown={(event) => event.preventDefault()}>
			<Suggestions query={draft.trim()} {text} onchoose={choose} />
		</div>
	{/if}
</div>

<style>
	.card {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		box-sizing: border-box;
		width: 100%;
		padding: 0.375rem 0.875rem;
		border-radius: var(--radius-2xl);
		background: var(--theme-surface);
		box-shadow: var(--shadow-panel);
	}

	.places {
		flex: 1;
		min-width: 0;
	}

	.row {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		box-sizing: border-box;
		min-height: 2.75rem;
	}

	.row:not(:last-child) {
		border-bottom: 1px solid var(--theme-line);
	}

	/* The end being chosen: the next search pick or map tap fills it. */
	.row.armed {
		min-height: 3rem;
		margin-block: 0.125rem;
		padding-inline: 0.625rem;
		border: 2px solid var(--theme-focus);
		border-radius: var(--radius-xl);
	}

	.icon {
		display: inline-flex;
		flex-shrink: 0;
		color: var(--theme-accent-text);
	}

	input,
	.label {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		color: var(--theme-text);
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	input {
		align-self: stretch;
		border: 0;
		outline: none;
		background: none;
	}

	input::placeholder {
		color: var(--theme-text-muted);
		font-weight: 400;
	}

	.tool,
	.side-button {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: var(--radius-full);
		color: var(--theme-text);
		cursor: pointer;
	}

	.tool {
		width: 2rem;
		margin-inline: -0.25rem;
		color: var(--theme-text-muted);
	}

	.side {
		display: flex;
		flex-direction: column;
		/* 22px icons at the edge of the card; the rest is tap area. */
		margin-inline: -0.6875rem;
	}

	.tool:hover,
	.side-button:hover {
		background: var(--theme-soft);
	}

	.tool:focus-visible,
	.side-button:focus-visible {
		outline: 3px solid var(--theme-focus);
		outline-offset: -3px;
	}

	button:disabled {
		opacity: 0.4;
		cursor: default;
	}

	/* iOS zooms into any field under 16px. */
	@media (pointer: coarse) {
		input {
			font-size: 1rem;
		}
	}

	@media (min-width: 64rem) {
		.card {
			padding-inline: 1rem;
		}
	}

	.fields {
		position: absolute;
		top: 1rem;
		right: 1rem;
		left: 1rem;
		z-index: 25;
	}

	.results {
		overflow-y: auto;
		overscroll-behavior: contain;
	}

	@media (max-width: 47.99rem) {
		/* Searching is a page of its own on a phone. */
		.searching {
			inset: 0;
			z-index: 45;
			display: flex;
			flex-direction: column;
			gap: 0.5rem;
			padding: 0.75rem 1rem 0;
			background: var(--theme-page);
		}
	}

	@media (min-width: 48rem) {
		.fields {
			top: var(--map-edge);
			right: auto;
			left: var(--map-edge);
			width: var(--map-search-width);
		}

		.results {
			max-height: min(50vh, 26rem);
			margin-top: 0.5rem;
			padding: 1rem;
			border-radius: var(--radius-2xl);
			background: var(--theme-surface);
			box-shadow: var(--shadow-panel);
		}
	}
</style>

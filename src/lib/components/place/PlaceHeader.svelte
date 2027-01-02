<script lang="ts">
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import type { PageLink } from '#lib/stores/new/ui/SheetStore.svelte.js';
	import { copyTextToClipboard } from '#lib/utils/clipboard.js';
	import {
		getSavedPlacesStore,
		getSheetStore,
		getToast,
		getUserLocation
	} from '#lib/utils/context.js';
	import { getGoogleMapsPinUrl } from '#lib/utils/google-maps-links.js';

	/**
	 * The header every place page shares: its name with Back and the one X, a
	 * plain line that says what it is, Directions and Save side by side, then a
	 * sideways row of smaller actions. Sticky; once the body scrolls only the
	 * name line stays.
	 */
	type Props = {
		title: string;
		/** What it is called where the name alone says too little ("IRRI"). */
		suffix?: string | null;
		/** Category as plain text, never a pill: it is not tappable. */
		label?: string | null;
		/** One line of facts, "42 rooms, 3 classes now". */
		facts?: string | null;
		/** The page this one belongs to, named over the title. */
		parent?: PageLink | null;
		/** Where it stands; without it there are no directions. */
		at?: { lat: number | null; lon: number | null } | null;
		/** Directions to this, "building:35"; else to `at`. */
		to?: string;
		/** The name to look up in Google Maps, if it is not the title. */
		pinName?: string;
		/** Instead of Directions and Save, for what has no one place. */
		main?: Snippet;
		/** Pills before Share. */
		pills?: Snippet;
	};

	let {
		title,
		suffix,
		label,
		facts,
		parent = null,
		at,
		to,
		pinName,
		main,
		pills
	}: Props = $props();

	const sheet = getSheetStore();
	const toastStore = getToast();
	const userLocation = getUserLocation();
	const savedPlaces = getSavedPlacesStore();

	const pin = $derived(at?.lat != null && at.lon != null ? { lat: at.lat, lon: at.lon } : null);
	const saved = $derived(savedPlaces.isSaved(page.url.pathname));
	const directionsHref = $derived(
		pin &&
			`/map/directions?${new URLSearchParams({ to: to ?? `${pin.lat},${pin.lon}`, name: title })}`
	);

	const recordView = () => savedPlaces.record(page.url.pathname, title);
	onMount(recordView);
	afterNavigate(recordView);

	// On phones Back stands on the map, above the sheet.
	$effect(() => {
		sheet.parent = parent;
		return () => {
			sheet.parent = null;
		};
	});

	function toggleSaved() {
		const now = savedPlaces.toggle(page.url.pathname, title);
		toastStore.show(now ? 'Saved' : 'Removed from Saved', 'success');
	}

	async function share() {
		const url = page.url.href;
		try {
			if (navigator.share && matchMedia('(pointer: coarse)').matches) {
				await navigator.share({ title, url });
				return;
			}
			await copyTextToClipboard(url);
			toastStore.show('Link copied', 'success');
		} catch (error) {
			// Closing the phone's own share sheet is not a failure.
			if (error instanceof DOMException && error.name === 'AbortError') return;
			toastStore.show("Couldn't copy the link. Try again.", 'error');
		}
	}

	let headerEl = $state<HTMLElement | null>(null);
	let stuck = $state(false);
	$effect(() => {
		const scroller = headerEl?.closest<HTMLElement>('.bottom-sheet__body');
		if (!scroller) return;
		// Shrinking moves content up, which must not unstick it.
		const sync = () => (stuck = scroller.scrollTop > (stuck ? 2 : 12));
		sync();
		scroller.addEventListener('scroll', sync, { passive: true });
		return () => scroller.removeEventListener('scroll', sync);
	});
</script>

<header class="place-sheet-header" class:place-sheet-header--stuck={stuck} bind:this={headerEl}>
	<div class="title-row">
		{#if sheet.origin && !parent}
			<a
				class="icon-button back"
				href={sheet.origin.href}
				aria-label={`Back to ${sheet.origin.label}`}
			>
				<DesignIcon name="back" size={24} />
			</a>
		{/if}
		<div class="title">
			{#if parent}
				<a class="parent" href={parent.href}>
					<DesignIcon name="back" size={16} />
					<span class="sr-only">Back to</span>
					{parent.label}
				</a>
			{/if}
			<h2 class:big={parent}>{title}</h2>
			{#if suffix}<p>{suffix}</p>{/if}
			{#if label || facts}<p>{[label, facts].filter(Boolean).join(', ')}</p>{/if}
		</div>
		<a class="icon-button" href="/map" aria-label={`Close ${title}`}>
			<DesignIcon name="close" size={24} />
		</a>
	</div>
	<div class="row">
		{#if main}
			{@render main()}
		{:else}
			{#if directionsHref}
				<Button
					href={directionsHref}
					aria-label={`Get directions to ${title}`}
					onclick={() => userLocation.requestLocation()}
				>
					{#snippet icon()}<DesignIcon name="directions" />{/snippet}
					Directions
				</Button>
			{/if}
			<Button kind="secondary" aria-pressed={saved} onclick={toggleSaved}>
				{#snippet icon()}<DesignIcon name={saved ? 'check' : 'star'} />{/snippet}
				{saved ? 'Saved' : 'Save'}
			</Button>
		{/if}
	</div>
	<div class="more">
		{@render pills?.()}
		<button type="button" onclick={share}><DesignIcon name="share" size={18} />Share</button>
		{#if pin}
			<a
				href={getGoogleMapsPinUrl(pin.lat, pin.lon, pinName ?? title)}
				target="_blank"
				rel="noopener noreferrer"
				aria-label={`Open ${pinName ?? title} in Google Maps`}
			>
				<DesignIcon name="external" size={18} />Google Maps
			</a>
		{/if}
	</div>
</header>

<style>
	.place-sheet-header {
		position: sticky;
		top: 0;
		z-index: 4;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		flex-shrink: 0;
		/* Runs to the sheet's edges, so rows do not show beside it. */
		margin-inline: calc(-1 * var(--sheet-pad, 1rem));
		padding-inline: var(--sheet-pad, 1rem);
		background: var(--theme-surface);
	}

	.place-sheet-header--stuck {
		padding-bottom: 0.75rem;
	}

	.title-row {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}

	.title {
		flex: 1;
		min-width: 0;
	}

	h2 {
		font-size: 1.25rem;
		font-weight: 700;
		line-height: 1.25;
		overflow-wrap: anywhere;
	}

	/* 18px of the sheet, 44px to tap. */
	.parent {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		margin-bottom: 0.125rem;
		color: var(--theme-accent-text);
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
		text-align: left;
		cursor: pointer;
	}

	.parent::after {
		content: '';
		position: absolute;
		inset: -0.8125rem -0.25rem;
	}

	.parent:hover {
		text-decoration: underline;
	}

	.parent:focus-visible {
		outline: 3px solid var(--theme-focus);
		outline-offset: 2px;
	}

	p {
		margin-top: 0.125rem;
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	/* 24px icon; the margin gives back the rest of its 44px tap area. */
	.icon-button {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		width: 2.75rem;
		height: 2.75rem;
		margin: -0.625rem;
		border-radius: var(--radius-full);
		color: var(--theme-text);
		cursor: pointer;
	}

	/* On phones Back stands on the map above the sheet. */
	@media (max-width: 47.99rem) and (orientation: portrait) {
		.back {
			display: none;
		}
	}

	.icon-button:hover {
		background: var(--theme-soft);
	}

	.icon-button:focus-visible {
		outline: 3px solid var(--theme-focus);
		outline-offset: -3px;
	}

	.row {
		display: flex;
		gap: 0.5rem;
	}

	.place-sheet-header--stuck :is(.row, .more) {
		display: none;
	}

	.row > :global(*) {
		flex: 1 1 0;
	}

	.more {
		display: flex;
		gap: 0.5rem;
		margin-inline: calc(-1 * var(--sheet-pad, 1rem));
		padding-inline: var(--sheet-pad, 1rem);
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scrollbar-width: none;
	}

	.more :global(:is(a, button)) {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: 0.375rem;
		box-sizing: border-box;
		height: 2.75rem;
		padding: 0 0.875rem;
		border: 1px solid var(--theme-line);
		border-radius: var(--radius-full);
		background: var(--theme-surface);
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
		white-space: nowrap;
		cursor: pointer;
	}

	.more :global(:is(a, button):hover) {
		background: var(--theme-soft);
	}

	.more :global(:is(a, button):focus-visible) {
		outline: 3px solid var(--theme-focus);
		outline-offset: -2px;
	}

	.more :global(:is(a, button) > span) {
		color: var(--theme-accent-text);
	}

	@media (min-width: 64rem) {
		.big {
			font-size: 1.625rem;
			line-height: 1.2;
		}

		.place-sheet-header {
			gap: 0.875rem;
		}

		.place-sheet-header--stuck {
			padding-bottom: 0.875rem;
		}
	}
</style>

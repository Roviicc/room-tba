<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import { darkenForWhiteText } from '#lib/utils/color-contrast.js';
	import { getUserLocation } from '#lib/utils/context.js';
	import type { Navigation } from './navigation.svelte.js';

	/** The current step in large type, where the search bar was. */
	type Props = {
		nav: Navigation;
		/** Where the trip ends; its room is found inside a building. */
		destination: string;
		room: { code: string; buildingName: string | null } | null;
		onoverview: () => void;
		onrecenter: () => void;
		height?: number;
	};
	let { nav, destination, room, onoverview, onrecenter, height = $bindable(0) }: Props = $props();

	const userLocation = getUserLocation();

	const view = $derived.by(() => {
		const { step } = nav;
		if (nav.arrived || !step) {
			return room
				? {
						icon: 'stairs',
						text: `Now find ${room.code}`,
						detail: room.buildingName && `You’re at ${room.buildingName}`
					}
				: { icon: 'flag', text: `Arrived at ${destination}`, detail: null };
		}
		return {
			icon: step.kind === 'walk' ? 'walk' : step.kind === 'board' ? 'jeepney' : 'flag',
			text: step.text,
			detail:
				step.kind === 'board'
					? 'Check the signboard or ask the driver'
					: step.kind === 'walk' && !nav.next && room?.buildingName
						? room.buildingName
						: step.detail
		};
	});
	const then = $derived(
		nav.arrived
			? null
			: nav.next
				? nav.next.text.charAt(0).toLowerCase() + nav.next.text.slice(1)
				: room && 'find the room inside'
	);
</script>

<div class="nav-banner" bind:offsetHeight={height}>
	<div
		class="card"
		role="status"
		aria-live="polite"
		style:background={nav.step?.color && !nav.arrived
			? darkenForWhiteText(nav.step.color)
			: undefined}
	>
		<DesignIcon name={view.icon} size={28} />
		<div>
			<p class="text">{view.text}</p>
			{#if view.detail}<p>{view.detail}</p>{/if}
		</div>
	</div>
	{#if then}<p class="pill">Then: {then}</p>{/if}
</div>
<!-- Over the sheet, by the map's own controls. -->
<div class="camera">
	<button type="button" class="pill" onclick={onoverview}>
		<DesignIcon name="route" size={18} />
		Whole route
	</button>
	{#if userLocation.followMode === 'off'}
		<button type="button" class="pill main" onclick={onrecenter}>
			<DesignIcon name="locate" size={18} />
			Back to me
		</button>
	{/if}
</div>

<style>
	.camera {
		position: absolute;
		bottom: 1.5rem;
		left: 50%;
		z-index: 16;
		display: flex;
		gap: 0.5rem;
		translate: -50% 0;
	}

	@media (max-width: 47.99rem) {
		.camera {
			top: calc(var(--sheet-top, 60dvh) - 2.25rem);
			bottom: auto;
			left: 0.75rem;
			translate: 0 -100%;
		}
	}

	.nav-banner {
		position: absolute;
		top: 1rem;
		right: 1rem;
		left: 1rem;
		z-index: 25;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.card {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		padding: 0.875rem 1rem;
		border-radius: var(--radius-2xl);
		background: var(--theme-accent-fill);
		box-shadow: var(--shadow-panel);
		color: #fff;
		font-size: 0.875rem;
		line-height: 1.4;
		pointer-events: auto;
	}

	.card > div {
		min-width: 0;
	}

	.text {
		font-size: 1.25rem;
		font-weight: 700;
		line-height: 1.25;
		overflow-wrap: anywhere;
	}

	.pill {
		display: inline-flex;
		align-self: start;
		align-items: center;
		gap: 0.375rem;
		padding: 0.5rem 0.75rem;
		border-radius: var(--radius-full);
		background: var(--theme-surface);
		box-shadow: var(--shadow-control);
		color: var(--theme-text);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	.pill.main {
		background: var(--theme-accent-fill);
		color: #fff;
	}

	button.pill {
		position: relative;
		font-weight: 600;
		pointer-events: auto;
		cursor: pointer;
	}

	/* 36px tall to look at, 44px to tap. */
	button.pill::after {
		content: '';
		position: absolute;
		inset: -0.25rem 0;
	}

	button.pill:focus-visible {
		outline: 3px solid var(--theme-focus);
	}

	@media (min-width: 48rem) {
		.nav-banner {
			top: var(--map-edge);
			right: auto;
			left: var(--map-edge);
			width: var(--map-search-width);
		}

		.camera {
			bottom: calc(var(--mobile-bottom-nav-height) + 1.5rem);
		}
	}
</style>

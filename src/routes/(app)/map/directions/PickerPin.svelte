<script lang="ts">
	import PinBalloon from '#lib/components/map/PinBalloon.svelte';
	import { getMapStore, getSheetStore } from '#lib/utils/context.js';

	/** The pin that stands still while the map moves under it. */
	const map = getMapStore();
	const sheet = getSheetStore();
	let width = $state(0);
	const at = $derived.by(() => {
		// The free part of the map changes with the window and the sheet.
		void [width, sheet.top];
		return map.freeCenter();
	});
</script>

<svelte:window bind:innerWidth={width} />
<p>Move the map to place the pin</p>
<div class="pin" style:left="{at[0]}px" style:top="{at[1]}px" aria-hidden="true">
	<PinBalloon />
	<span></span>
</div>

<style>
	p,
	.pin {
		position: absolute;
		z-index: 12;
		pointer-events: none;
	}

	p {
		top: 0.75rem;
		left: 0.75rem;
		padding: 0.5rem 0.75rem;
		border-radius: var(--radius-full);
		background: var(--theme-surface);
		box-shadow: var(--shadow-control);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	.pin {
		translate: -50% -100%;
	}

	span {
		position: absolute;
		top: 18px;
		left: 18px;
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: var(--theme-pin-ring);
	}

	@media (min-width: 48rem) {
		p {
			top: var(--map-edge);
			left: 50%;
			translate: -50% 0;
		}
	}
</style>

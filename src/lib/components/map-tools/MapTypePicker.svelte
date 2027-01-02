<script lang="ts">
	import { online } from 'svelte/reactivity/window';
	import Notice from '#lib/components/ui/Notice.svelte';
	import type { MapType } from '#lib/stores/new/map/MapTypeStore.svelte.js';
	import { getMapTypeStore } from '#lib/utils/context.js';

	/** One choice between the drawn map and satellite photos. */
	const mapType = getMapTypeStore();
	const available = $derived(mapType.satelliteAvailable && online.current !== false);
	const options: { id: MapType; label: string }[] = [
		{ id: 'street', label: 'Default' },
		{ id: 'satellite', label: 'Satellite' }
	];
</script>

<fieldset>
	<legend class="sr-only">Map style</legend>
	{#each options as option (option.id)}
		{@const checked = mapType.type === option.id}
		{@const disabled = option.id === 'satellite' && !available}
		<label class:checked class:disabled>
			<input
				class="sr-only"
				type="radio"
				name="map-style"
				value={option.id}
				{checked}
				{disabled}
				aria-describedby={disabled ? 'map-style-note' : undefined}
				onchange={() => mapType.set(option.id)}
			/>
			<!-- A few blocks, a lawn and a path, in the map's own colors. -->
			<svg
				class={option.id}
				viewBox="0 0 164 56"
				preserveAspectRatio="xMinYMin slice"
				aria-hidden="true"
			>
				<path class="lawn" d="M102 28 131 13 117 0h47v56h-47z" />
				<path
					class="block"
					d="m0-2 27-2 7 15L65 4l33 62-9-1-24-60-31 14 12 25-31 14L0 25zM74-2h40l6 18-30 14z"
				/>
				<path class="path" d="m130 0-7 32 2 18 39-20M125 50l-8 6" />
			</svg>
			{option.label}{checked ? ', on' : ''}
		</label>
	{/each}
</fieldset>
{#if !available}
	<div id="map-style-note">
		<Notice
			icon="offline"
			title={online.current === false
				? 'You’re offline. Satellite needs internet.'
				: 'Satellite isn’t available right now.'}
		/>
	</div>
{/if}

<style>
	fieldset {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}

	label {
		display: grid;
		gap: 0.375rem;
		min-width: 0;
		padding: 0.25rem 0.25rem 0.75rem;
		border: 1px solid var(--theme-line);
		border-radius: var(--radius-xl);
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
		text-align: center;
		cursor: pointer;
	}

	.checked {
		border: 2px solid var(--theme-accent-text);
		color: var(--theme-accent-text);
	}

	.disabled {
		color: var(--theme-text-muted);
		cursor: default;
	}

	.disabled svg {
		opacity: 0.55;
	}

	label:has(:focus-visible) {
		outline: 3px solid var(--theme-focus);
		outline-offset: 2px;
	}

	svg {
		--ground: #f3f6f1;
		--block: #e4deda;
		--edge: #bcb3ad;
		--lawn: #d3e9ce;
		--path: #fff;
		display: block;
		width: 100%;
		height: 3.5rem;
		border-radius: 0.5rem;
		background: var(--ground);
	}

	:global([data-theme='dark']) svg {
		--ground: #1a1917;
		--block: #3a3432;
		--edge: #5e5552;
		--lawn: #2a362a;
		--path: #4d4643;
	}

	svg.satellite {
		--ground: #9b928f;
		--block: #928882;
		--edge: #7e736d;
		--lawn: #8b8f80;
		--path: #b0a8a4;
	}

	.lawn {
		fill: var(--lawn);
	}

	.block {
		fill: var(--block);
		stroke: var(--edge);
	}

	.path {
		fill: none;
		stroke: var(--path);
		stroke-dasharray: 5 4;
		stroke-width: 4;
	}
</style>

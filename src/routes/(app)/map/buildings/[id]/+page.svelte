<script lang="ts">
	import { resolve } from '$app/paths';
	import { getBuildingById } from '#lib/functions/buildings.remote.js';
	import LineIcon from '#lib/components/map-chrome/LineIcon.svelte';
	import BuildingResult from './BuildingResult.svelte';
	import type { PageProps } from './$types';

	const { params }: PageProps = $props();
	const building = $derived(getBuildingById(params.id));
</script>

<a class="map-back" href={resolve('map/buildings')} aria-label="Back to buildings"
	><LineIcon name="Back" /></a
>

{#key params.id}
	<svelte:boundary>
		{#snippet failed(error, reset)}
			<div class="status" role="alert">
				{#if error && typeof error === 'object' && 'status' in error && error.status === 404}
					<h2>Building not found</h2>
					<a href={resolve('map/buildings')}>Browse buildings</a>
				{:else}
					<h2>Couldn’t load this building</h2>
					<button
						onclick={async () => {
							try {
								await building.refresh();
							} finally {
								reset();
							}
						}}>Try again</button
					>
				{/if}
			</div>
		{/snippet}
		{#snippet pending()}
			<div class="status" role="status">
				<span class="sr-only">Loading building</span>
				<span class="placeholder"></span><span class="placeholder"></span><span class="placeholder"
				></span>
			</div>
		{/snippet}
		<BuildingResult building={await building} />
	</svelte:boundary>
{/key}

<style>
	.status,
	.map-back {
		pointer-events: auto;
		background: var(--theme-surface);
		color: var(--theme-text);
		box-shadow: 0 4px 18px #170b061a;
	}
	.status {
		display: grid;
		gap: 16px;
		padding: 24px;
		width: min(100%, 408px);
		border-radius: 24px;
	}
	.status h2 {
		font-size: 20px;
		font-weight: 700;
	}
	.status button,
	.status a {
		text-align: left;
		color: var(--theme-accent-text);
		font-weight: 600;
	}
	.placeholder {
		height: 24px;
		border-radius: 8px;
		background: var(--theme-surface-2);
	}
	.placeholder:first-of-type + span {
		width: 65%;
	}
	.placeholder:last-child {
		height: 96px;
	}
	.map-back {
		display: none;
	}
	@media (max-width: 639px) {
		.status {
			width: 100%;
			border-radius: 24px 24px 0 0;
		}
		.map-back {
			display: grid;
			place-items: center;
			position: absolute;
			top: 16px;
			left: 16px;
			width: 36px;
			height: 36px;
			border-radius: 50%;
		}
	}
</style>

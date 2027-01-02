<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import { type CampusSpot, getCampusSpots } from '#lib/functions/campus.remote.js';
	import { SPOT_ICONS } from '#lib/utils/nearby.js';

	/** Find a building or dorm by name, to start from or to measure to. */
	type Props = {
		onpick: (place: CampusSpot & { lat: number; lon: number }) => void;
		/** List every place before anything is typed. */
		all?: boolean;
	};
	let { onpick, all = false }: Props = $props();

	let query = $state('');
	const places = $derived(
		(await getCampusSpots()).filter(
			(spot): spot is CampusSpot & { lat: number; lon: number } =>
				['building', 'dorm'].includes(spot.kind) && spot.lat !== null && spot.lon !== null
		)
	);
	const shown = $derived.by(() => {
		const words = query.trim().toLowerCase();
		if (!words) return all ? places : [];
		return places.filter((place) => place.name.toLowerCase().includes(words)).slice(0, 6);
	});
</script>

<label>
	<DesignIcon name="search" />
	<input
		type="search"
		placeholder="Search a building or dorm"
		aria-label="Search a building or dorm"
		bind:value={query}
	/>
</label>
{#if shown.length > 0}
	<ul>
		{#each shown as place (place.href)}
			<Row title={place.name} onclick={() => onpick(place)}>
				{#snippet icon()}<DesignIcon name={SPOT_ICONS[place.kind]} size={22} />{/snippet}
			</Row>
		{/each}
	</ul>
{:else if query.trim()}
	<p role="status">No building or dorm by that name.</p>
{/if}

<style>
	label {
		display: flex;
		flex: none;
		align-items: center;
		gap: 0.5rem;
		height: 2.875rem;
		padding-inline: 0.875rem;
		border-radius: var(--radius-full);
		background: var(--theme-soft);
		color: var(--theme-accent-text);
	}

	label:focus-within {
		outline: 3px solid var(--theme-focus);
	}

	input {
		flex: 1;
		min-width: 0;
		height: 100%;
		border: none;
		background: none;
		color: var(--theme-text);
		outline: none;
	}

	input::placeholder {
		color: var(--theme-text-muted);
		opacity: 1;
	}

	p {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}
</style>

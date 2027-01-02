<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import type { getRoomsOf } from '#lib/functions/rooms.remote.js';

	type Props = { rooms: Awaited<ReturnType<typeof getRoomsOf>>; empty: string };
	let { rooms, empty }: Props = $props();

	const groups = $derived([
		...Map.groupBy(rooms, (room) => room.buildingName ?? 'No building listed')
	]);
</script>

<section aria-label="Rooms">
	<h3>Rooms</h3>
	{#each groups as [building, inside] (building)}
		<details open={groups.length === 1}>
			<summary>
				<DesignIcon name="building" size={22} />
				<span>{building}</span>
				<small>{inside.length} {inside.length === 1 ? 'room' : 'rooms'}</small>
			</summary>
			<ul>
				{#each inside as room (room.id)}
					<Row
						title={room.code}
						detail={room.fullName ?? undefined}
						href={`/map/rooms/${room.id}`}
					/>
				{/each}
			</ul>
		</details>
	{:else}
		<p>{empty}</p>
	{/each}
</section>

<style>
	h3 {
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.3;
	}

	details:not(:last-child) {
		border-bottom: 1px solid var(--theme-line);
	}

	summary {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 2.75rem;
		padding-block: 0.5rem;
		font-weight: 600;
		line-height: 1.3;
		cursor: pointer;
		list-style: none;
	}

	summary:hover {
		background: var(--theme-soft);
	}

	summary:focus-visible {
		outline: 3px solid var(--theme-focus);
		outline-offset: -3px;
	}

	summary span {
		flex: 1;
	}

	small,
	p {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		font-weight: 400;
	}

	ul {
		padding-left: 2.125rem;
	}
</style>

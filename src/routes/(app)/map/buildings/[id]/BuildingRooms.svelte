<script lang="ts">
	import { resolve } from '$app/paths';
	import LineIcon from '#lib/components/map-chrome/LineIcon.svelte';
	import TermSelector from '#lib/components/TermSelector.svelte';
	import type { getRoomsByBuildingId } from '#lib/functions/rooms.remote.js';

	type Rooms = Awaited<ReturnType<typeof getRoomsByBuildingId>>;
	interface Props {
		rooms: Rooms;
		counts: Map<number, number> | null;
		preview: boolean;
		showAll: () => void;
		query?: string;
		onchoose?: (id: number) => void;
	}
	let { rooms, counts, preview, showAll, query = $bindable(''), onchoose }: Props = $props();
	let field = $state<HTMLInputElement>();
	const term = $derived(preview ? '' : query.trim().toLowerCase());
	const matches = $derived(
		term
			? rooms.filter(
					(room) =>
						room.code.toLowerCase().includes(term) ||
						room.divisionName?.toLowerCase().includes(term)
				)
			: rooms
	);
	const roomLabel = $derived(rooms.length + (rooms.length === 1 ? ' room' : ' rooms'));
	const heading = $derived(
		preview ? 'Rooms' : term ? matches.length + ' of ' + roomLabel : roomLabel
	);
	const groups = $derived.by(() => {
		const byName = new Map<string, Rooms>();
		if (!preview && !term && rooms.length > 12) {
			for (const room of rooms) {
				const name = room.divisionName ?? 'Other rooms';
				if (!byName.has(name)) byName.set(name, []);
				byName.get(name)?.push(room);
			}
		}
		return [...byName].sort(([a], [b]) =>
			a === 'Other rooms' ? 1 : b === 'Other rooms' ? -1 : a.localeCompare(b)
		);
	});

	function clear() {
		query = '';
		field?.focus();
	}
</script>

{#snippet rows(list: Rooms)}
	{#each list as room (room.id)}
		{@const count = counts?.get(room.id)}
		<a
			class="room"
			data-room-id={room.id}
			href={resolve(`map/rooms/${room.id}`)}
			onclick={(event) => {
				if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey)
					onchoose?.(room.id);
			}}
		>
			<LineIcon name="Class" />
			<strong>{room.code}</strong>
			{#if count != null}<small>{count} {count === 1 ? 'class' : 'classes'}</small>{/if}
			<LineIcon name="ChevronRight" size={16} />
		</a>
	{/each}
{/snippet}

<section aria-label="Building rooms">
	{#if !preview && rooms.length}
		<div class="room-search">
			<LineIcon name="Search" />
			<input
				bind:this={field}
				aria-label="Search rooms"
				placeholder="Search rooms"
				bind:value={query}
				autocomplete="off"
				enterkeyhint="search"
				onkeydown={(event) => {
					if (event.key === 'Escape') {
						event.preventDefault();
						event.stopPropagation();
						if (query) clear();
						else field?.blur();
					} else if (event.key === 'Enter') field?.blur();
				}}
			/>
			{#if query}<button
					aria-label="Clear search"
					onpointerdown={(event) => event.preventDefault()}
					onclick={clear}><LineIcon name="Close" /></button
				>{/if}
		</div>
	{/if}
	<div class="room-tools">
		<h3 aria-live="polite">{heading}</h3>
		{#if rooms.length}<TermSelector />{/if}
	</div>
	{#if !rooms.length}
		<p class="empty">No rooms listed for this building yet.</p>
	{:else if !matches.length}
		<div class="empty">
			<strong>No matching rooms</strong>
			<p>Try a different room code or clear your search.</p>
			<button class="all" onclick={clear}>Clear search</button>
		</div>
	{:else}
		{#if groups.length > 1}
			{#each groups as [name, list] (name)}
				<details data-division={name}>
					<summary>{name} ({list.length})</summary>
					{@render rows(list)}
				</details>
			{/each}
		{:else}
			{@render rows(preview ? rooms.slice(0, 3) : matches)}
		{/if}
		{#if preview || term}
			<button
				class="all"
				onclick={() => {
					query = '';
					if (preview) showAll();
				}}
				>View all {roomLabel}
				<LineIcon name="ChevronRight" size={16} /></button
			>
		{/if}
	{/if}
</section>

<style>
	.room-search,
	.room-tools,
	.room,
	.all {
		display: flex;
		align-items: center;
	}
	.room-search {
		gap: 8px;
		height: 40px;
		border: 1px solid var(--theme-border-strong);
		border-radius: 16px;
		padding: 0 8px 0 14px;
		color: var(--theme-text-2);
		margin: 12px 0;
	}
	.room-search:focus-within {
		outline: 2px solid var(--theme-focus);
		outline-offset: -2px;
		border-color: transparent;
	}
	input {
		flex: 1;
		min-width: 0;
		font-size: 16px;
		outline: none;
		color: var(--theme-text);
	}
	input::placeholder {
		color: var(--theme-text-2);
	}
	.room-search button {
		display: grid;
		place-items: center;
		width: 28px;
		height: 32px;
	}
	.room-tools {
		justify-content: space-between;
		gap: 4px;
		margin: 12px 0 8px;
	}
	h3 {
		font-size: clamp(16px, 5vw, 20px);
		line-height: 1.4;
		font-weight: 600;
		white-space: nowrap;
	}
	.room-tools :global(.term-filter-chip) {
		min-width: 0;
	}
	.room-tools :global(.term-filter-chip__button) {
		min-height: 0;
		max-width: 100%;
		height: 32px;
		font: inherit;
		font-size: 14px;
		font-weight: 600;
		line-height: 20px;
		gap: 4px;
		border: 0;
		background: var(--theme-surface-2);
		color: var(--theme-text);
		border-radius: 999px;
		padding: 0 12px;
		box-shadow: none;
	}
	.room-tools :global(.term-filter-chip__button svg:first-child) {
		display: none;
	}
	.room {
		min-height: 48px;
		gap: 12px;
		color: var(--theme-text-2);
		border-radius: 10px;
	}
	.room :global(span:first-child) {
		color: var(--theme-accent-text);
	}
	.room strong {
		color: var(--theme-text);
		font-weight: 600;
		font-size: 16px;
		overflow-wrap: anywhere;
		flex: 1;
	}
	small {
		font-size: 14px;
		white-space: nowrap;
	}
	.all {
		margin: 8px auto 0;
		gap: 4px;
		min-height: 36px;
		color: var(--theme-accent-text);
		font-weight: 600;
	}
	summary {
		padding-block: 12px;
		font-weight: 600;
		cursor: pointer;
	}
	.empty {
		text-align: center;
		padding: 20px 8px;
		color: var(--theme-text-2);
		font-size: 14px;
	}
	.empty strong {
		font-size: 18px;
		color: var(--theme-text);
	}
	@media (hover: hover) {
		.room:hover {
			background: var(--theme-surface-2);
		}
		.all:hover {
			text-decoration: underline;
		}
	}
	@media (max-width: 369px) {
		.room {
			gap: 8px;
		}
		.room strong {
			font-size: 15px;
		}
		small,
		.room-tools :global(.term-filter-chip__button) {
			font-size: 12px;
		}
	}
</style>

<script lang="ts">
	import Footprints from '@lucide/svelte/icons/footprints';
	import { getRoomWalkMinutes } from '#lib/functions/directions.remote.js';
	import { leaveByNote, type AgendaEntry } from '#lib/utils/planner/today-agenda.js';

	let {
		previous,
		entry,
		prominent = false
	}: { previous?: AgendaEntry; entry: AgendaEntry; prominent?: boolean } = $props();
</script>

{#if previous?.roomCode && entry.roomCode && previous.roomCode !== entry.roomCode}
	{@const from = previous.roomCode}
	{@const to = entry.roomCode}
	<svelte:boundary>
		{#snippet pending()}{/snippet}
		{#snippet failed()}{/snippet}
		{@const walk = (await getRoomWalkMinutes([from, to]))[`${from}|${to}`]}
		{#if walk}
			{@const note = leaveByNote(previous.endMin, entry.startMin, walk, from)}
			{#if prominent}
				<div
					class="flex items-center gap-2 rounded-xl bg-(--schedule-bg) px-3 py-2 text-(--schedule-brand)"
				>
					<Footprints class="shrink-0" fill="currentColor" size={22} aria-hidden="true" />
					{#if note.startsWith('Leave by')}
						<div>
							<p class="text-xl font-semibold">{note.split(', ')[0]}</p>
							<p class="text-sm text-(--theme-text)">{walk} min walk from {from}</p>
						</div>
					{:else}
						<p class="font-semibold">{note}</p>
					{/if}
				</div>
			{:else}
				<p class="today-entry__leave px-3 pb-2 text-sm text-(--schedule-muted)">{note}</p>
			{/if}
		{/if}
	</svelte:boundary>
{/if}

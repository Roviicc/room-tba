<script lang="ts">
	import { isNoRoomNeededClassType } from '#lib/amis/room-scheduled-types.js';
	import { classTypeName } from '#lib/utils/room-day.js';
	import { groupClassesByOffering } from '#lib/utils/class-offering-groups.js';
	import { courseHref } from '#lib/utils/class-offering-groups.js';
	import type { ClassMapValue } from '#lib/utils/types.js';
	import Row from '#lib/components/ui/Row.svelte';

	/** Classes of many courses, one row per section; its page has the rest. */
	let { classes }: { classes: ClassMapValue[] } = $props();

	const groups = $derived(groupClassesByOffering(classes));

	function summary(row: ClassMapValue): string {
		const room =
			row.roomCode ?? (isNoRoomNeededClassType(row.type) ? 'no room needed' : 'room TBA');
		return [classTypeName(row.type), row.schedule?.join('; ') || 'time TBA', room]
			.filter(Boolean)
			.join(', ');
	}
</script>

<ul aria-label="Classes">
	{#each groups as group (group.key)}
		<Row
			title={`${group.courseCode} ${group.section}`}
			detail={[group.courseTitle, ...group.sections.map(summary)].filter(Boolean).join('. ')}
			href={courseHref(group.courseCode, group.section)}
		/>
	{/each}
</ul>

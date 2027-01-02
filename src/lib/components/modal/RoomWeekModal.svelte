<script lang="ts">
	import ScheduleRender from '#lib/components/room/ScheduleRender.svelte';
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';
	import type { getClassesByRoomId } from '#lib/functions/classes.remote.js';
	import { getEscapeActions, getModalStore } from '#lib/utils/context.js';

	/** A room's classes as a week at a glance. */
	type Data = { code: string; classes: Awaited<ReturnType<typeof getClassesByRoomId>> };

	const escapeActionStack = getEscapeActions();
	const data = $derived(getModalStore().getDataRecord() as Data | null);
</script>

{#if data}
	<PanelHeader
		title={data.code}
		detail="Classes this week"
		onclose={() => escapeActionStack.trigger()}
	/>
	<div><ScheduleRender roomCode={data.code} classes={data.classes} /></div>
{/if}

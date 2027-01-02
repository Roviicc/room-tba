<script lang="ts">
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';
	import TermSelector from '#lib/components/TermSelector.svelte';
	import { getClassesByCourseCode } from '#lib/functions/classes.remote.js';
	import { getTermStore } from '#lib/utils/context.js';
	import CourseSections from './CourseSections.svelte';

	/** One course this semester: its lectures, or the one that is open. */
	let { course, section }: { course: string; section: string | null } = $props();

	const termStore = getTermStore();
	const same = (code: string | null) => code?.trim().toUpperCase() === course.trim().toUpperCase();
	// "MATH 27" also finds "MATH 270", which is another course.
	const classes = $derived(
		termStore.activeTermId === null
			? []
			: (
					await getClassesByCourseCode({ termId: termStore.activeTermId, courseCode: course })
				).filter((row) => same(row.courseCode))
	);
</script>

{#if classes.length > 0}
	<CourseSections title={course} {classes} {section} />
{:else}
	<PanelHeader title={course} detail="No classes this semester" onclose="/map/classes" />
	<p>It may be offered in another semester. Pick one to check.</p>
	<TermSelector />
{/if}

<style>
	p {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}
</style>

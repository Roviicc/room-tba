<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { getPlannerStore } from '#lib/utils/context.js';
	import {
		groupClassesByOffering,
		type ClassOfferingGroup
	} from '#lib/utils/class-offering-groups.js';
	import { formatScheduleShort } from '#lib/utils/planner/format.js';
	import { sectionBlocks } from '#lib/utils/planner/conflicts.js';
	import type { GroupMemberView } from '#lib/utils/planner/group-view.js';
	import LineIcon from '#lib/components/map-chrome/LineIcon.svelte';

	const { termId, members }: { termId: number; members: GroupMemberView[] } = $props();
	const planner = getPlannerStore();
	const desktop = new MediaQuery('(min-width: 1100px)');
	let query = $state('');
	let courses = $state.raw<ClassOfferingGroup[]>([]);
	let searchStatus = $state<'idle' | 'loading' | 'ready' | 'error'>('idle');
	let retry = $state(0);

	$effect(() => {
		const code = query.trim();
		const term = termId;
		void retry;
		if (!code) {
			searchStatus = 'idle';
			return;
		}
		searchStatus = 'loading';
		let stale = false;
		const timer = setTimeout(async () => {
			try {
				const rows = await planner.classesByCourseCode(term, code);
				if (stale) return;
				courses = groupClassesByOffering(rows).filter((g) => !g.key.startsWith('__solo__'));
				searchStatus = 'ready';
			} catch {
				if (!stale) searchStatus = 'error';
			}
		}, 250);
		return () => {
			stale = true;
			clearTimeout(timer);
		};
	});

	function fit(course: ClassOfferingGroup) {
		const meetings = course.sections.map((s) =>
			sectionBlocks({
				courseCode: course.courseCode,
				section: s.section ?? course.section,
				type: s.type ?? '',
				schedule: s.schedule ?? [],
				roomCode: s.roomCode ?? null,
				courseTitle: s.courseTitle ?? null
			})
		);
		if (meetings.some((m) => !m.length)) return 'Schedule to be announced';
		const slots = meetings.flat();
		const available = members.filter(
			(m) =>
				!m.blocks.some((b) =>
					slots.some(
						(s) => s.dayIndex === b.dayIndex && s.startMin < b.endMin && s.endMin > b.startMin
					)
				)
		);
		return available.length + ' of ' + members.length + ' free for all meetings';
	}
</script>

<section aria-label="Find a class together">
	<h2>Find a class together</h2>
	<label class="group-field">
		<LineIcon name="Search" />
		<input
			type="search"
			bind:value={query}
			aria-label="Find a class together"
			placeholder={desktop.current ? 'Search courses' : 'Find a class together'}
		/>
	</label>
	{#if searchStatus !== 'idle'}
		<div class="group-card mt-2 p-3" aria-live="polite">
			{#if searchStatus === 'loading'}Looking for courses…
			{:else if searchStatus === 'error'}
				Couldn’t load courses. <button class="underline" onclick={() => retry++} type="button"
					>Try again</button
				>
			{:else if !courses.length}No matching courses this term.
			{:else}
				<ul>
					{#each courses as course (course.key)}
						<li>
							<strong>{course.courseCode} {course.section}</strong>
							{#each course.sections as part}
								<p class="text-muted">
									{part.type} · {part.schedule?.map(formatScheduleShort).join(', ') || 'TBA'}
								</p>
							{/each}
							{#if members.length}<p>{fit(course)}</p>{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{/if}
</section>

<style>
	h2 {
		display: none;
		font-size: 1rem;
		line-height: 1.5rem;
		font-weight: 600;
		margin-bottom: 12px;
	}
	label {
		display: flex;
		align-items: center;
		gap: 8px;
		color: var(--color-muted);
	}
	label:focus-within {
		outline: 2px solid var(--theme-blue-text, #1159bd);
		outline-offset: 2px;
	}
	input {
		min-width: 0;
		width: 100%;
		height: 100%;
		background: transparent;
		color: var(--color-ink);
		outline: none !important;
	}
	input::placeholder {
		color: var(--color-muted);
	}
	li {
		padding: 8px 0;
	}
	li + li {
		border-top: 1px solid var(--color-border);
	}
	@media (min-width: 1100px) {
		h2 {
			display: block;
		}
	}
</style>

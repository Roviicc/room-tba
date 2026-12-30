<script lang="ts">
	import LineIcon from '#lib/components/map-chrome/LineIcon.svelte';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { onDestroy, tick } from 'svelte';
	import { debounce } from 'es-toolkit';
	import { SvelteSet } from 'svelte/reactivity';
	import {
		groupClassesByOffering,
		offeringGroupKey,
		type ClassOfferingGroup
	} from '#lib/utils/class-offering-groups.js';
	import { isNoRoomNeededClassType } from '#lib/amis/room-scheduled-types.js';
	import { formatScheduleShort, formatSectionType } from '#lib/utils/planner/format.js';
	import { getPlannerStore, getTermStore, getToast } from '#lib/utils/context.js';
	import { readLocalJson, writeLocalJson } from '#lib/utils/locStorage.js';
	import { fetchPrograms, PLANNER_PROGRAM_KEY } from '#lib/utils/planner/program-courses.js';
	import type { PlannedSection } from '#lib/utils/planner/types.js';
	import type { ClassMapValue } from '#lib/utils/types.d.ts';
	import AmisInstructor from './AmisInstructor.svelte';

	const {
		externalProgram = '',
		onsearch,
		onback,
		onfind
	}: {
		externalProgram?: string;
		onsearch?: (active: boolean) => void;
		onback?: () => void;
		onfind?: () => void;
	} = $props();

	const plannerStore = getPlannerStore();
	const termStore = getTermStore();
	const toastStore = getToast();

	const termId = $derived(plannerStore.activePlan?.termId ?? termStore.activeTermId);

	let query = $state('');
	let input = $state<HTMLInputElement>();
	let browsing = $state(false);
	let undo = $state<{
		id: string;
		added: ClassOfferingGroup;
		previous: ClassOfferingGroup | undefined;
		reminders: PlannedSection[];
	} | null>(null);
	const recent = $derived(undo?.id === plannerStore.activePlan?.id ? undo : null);
	let courseCode = $state('');
	const setCourseCode = debounce((value: string) => {
		courseCode = value.trim();
	}, 250);
	onDestroy(() => setCourseCode.cancel());
	const expanded = new SvelteSet<string>();
	const planCourses = $derived([
		...new Set((plannerStore.activePlan?.sections ?? []).map((s) => s.courseCode))
	]);

	let programCode = $derived(externalProgram || readLocalJson<string>(PLANNER_PROGRAM_KEY, ''));

	function pickProgram(code: string) {
		programCode = code;
		writeLocalJson(PLANNER_PROGRAM_KEY, code);
	}

	function searchCourse(code: string) {
		setCourseCode.cancel();
		expanded.clear();
		browsing = false;
		onsearch?.(!!code);
		query = code;
		courseCode = code;
	}

	async function resetSearch(browse = false) {
		searchCourse('');
		browsing = browse;
		onsearch?.(browse);
		if (!browse) {
			await tick();
			input?.focus();
		}
	}

	type CourseGroup = {
		/** Stable list/expand key: courseCode + title. */
		key: string;
		courseCode: string;
		title: string | null;
		offerings: ClassOfferingGroup[];
	};

	/** Bucket by code + title so shared codes with different titles (e.g. HK 12) split. */
	function courseGroupKey(courseCode: string, title: string | null | undefined): string {
		return `${courseCode}::${title ?? ''}`;
	}

	function groupCourses(rows: ClassMapValue[]): CourseGroup[] {
		const byCourse = new Map<string, CourseGroup>();
		for (const offering of groupClassesByOffering(rows)) {
			if (offering.key.startsWith('__solo__')) continue;
			const key = courseGroupKey(offering.courseCode, offering.courseTitle);
			let course = byCourse.get(key);
			if (!course) {
				course = {
					key,
					courseCode: offering.courseCode,
					title: offering.courseTitle,
					offerings: []
				};
				byCourse.set(key, course);
			}
			if (!course.title && offering.courseTitle) {
				course.title = offering.courseTitle;
			}
			course.offerings.push(offering);
		}
		return [...byCourse.values()].sort((a, b) => {
			const byCode = a.courseCode.localeCompare(b.courseCode);
			if (byCode !== 0) return byCode;
			return (a.title ?? '').localeCompare(b.title ?? '');
		});
	}

	function toggleExpanded(key: string) {
		if (expanded.has(key)) expanded.delete(key);
		else expanded.add(key);
	}

	function togglePlan(offering: ClassOfferingGroup, course: CourseGroup) {
		const key = offeringGroupKey(offering.courseCode, offering.section);
		if (!key) return;
		if (plannerStore.addedKeys.has(key)) {
			plannerStore.removeSections(offering.sections);
			undo = null;
		} else {
			// One section per course: picking a different section of a course you've
			// already added swaps it in rather than stacking multiple labs (#13).
			const previous = course.offerings.find((item) =>
				plannerStore.addedKeys.has(offeringGroupKey(item.courseCode, item.section) ?? '')
			);
			const reminders =
				plannerStore.activePlan?.sections.filter(
					(section) => section.courseCode === offering.courseCode && section.note
				) ?? [];
			plannerStore.replaceCourse(offering.courseCode, offering.sections);
			const id = plannerStore.activePlan?.id;
			if (id) undo = { id, added: offering, previous, reminders };
		}
	}

	function undoAdd() {
		if (!recent) return;
		const { added, previous, reminders } = recent;
		plannerStore.removeSections(added.sections);
		if (previous) {
			plannerStore.addOffering(previous.sections);
			for (const section of reminders) {
				if (section.note)
					plannerStore.updateSectionNote(
						section.courseCode,
						section.section,
						section.type,
						section.note
					);
			}
		}
		undo = null;
		toastStore.show('Change undone', 'success');
	}

	/** One line per component: "Lec WF 4–5 PM · EAA LH". */
	function offeringParts(offering: ClassOfferingGroup): string[] {
		return offering.sections.map((s) => {
			const type = formatSectionType(s.type);
			if (!s.roomCode && isNoRoomNeededClassType(s.type)) return `${type}, no room needed`;
			const sched = s.schedule?.length ? s.schedule.map(formatScheduleShort).join(', ') : 'TBA';
			const guess = s.probableLocation?.roomCode;
			const room = s.roomCode
				? ` · ${s.roomCode}`
				: guess
					? `, room TBA (maybe ${guess})`
					: ', room TBA';
			return `${type} ${sched}${room}`;
		});
	}

	/** Drop shared HK 12 base name + parens; leave the activity (e.g. Badminton). */
	function stripHk12Title(title: string | null | undefined): string {
		if (!title) return '';
		return title
			.replace(/Human Kinetics Activities/gi, '')
			.replace(/[()]/g, '')
			.replace(/\s+/g, ' ')
			.trim();
	}
</script>

<aside class="course-search" aria-label="Search courses">
	<div class="heading">
		<h2>{planCourses.length || query || browsing ? 'Add a class' : 'Add your first class'}</h2>
		{#if onback && (planCourses.length || query || browsing)}
			<button
				type="button"
				class="link"
				onclick={() => {
					searchCourse('');
					onback();
				}}>{recent ? 'View plan' : 'Back to plan'}</button
			>
		{/if}
	</div>
	<label class="course-search__box">
		<LineIcon name="Search" size={18} />
		<input
			id="planner-course-search"
			type="search"
			aria-label="Search courses"
			placeholder="Search courses"
			autocomplete="off"
			bind:this={input}
			bind:value={query}
			onkeydown={(event) => {
				if (event.key === 'Escape' && event.currentTarget.value) {
					event.stopPropagation();
					event.preventDefault();
					searchCourse('');
				}
			}}
			oninput={(event) => {
				const value = event.currentTarget.value;
				browsing = false;
				expanded.clear();
				onsearch?.(!!value.trim());
				if (value.trim()) setCourseCode(value);
				else searchCourse('');
			}}
		/>
	</label>
	{#if browsing}
		<div class="letters" role="group" aria-label="Browse courses by first letter">
			{#each 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' as letter (letter)}
				<button
					type="button"
					class="chip"
					aria-pressed={courseCode === letter}
					onclick={() => {
						expanded.clear();
						courseCode = letter;
					}}>{letter}</button
				>
			{/each}
		</div>
	{/if}
	{#if !query.trim() && !browsing}
		<svelte:boundary>
			{#snippet pending()}<p role="status">Type a course code to find its sections.</p>{/snippet}
			{@const programs = await fetchPrograms()}
			{@const program = programs.find((p) => p.code === programCode)}
			{@const programCourses = program?.courses.filter((code) => !planCourses.includes(code)) ?? []}
			{#if programs.length}
				<label class="program"
					>Your program <span aria-hidden="true">(optional)</span>
					<select
						aria-label="Your program"
						value={programCode}
						onchange={(e) => pickProgram(e.currentTarget.value)}
					>
						<option value="">Pick your program</option>
						{#each programs as program (program.code)}<option value={program.code}
								>{program.name}</option
							>{/each}
					</select>
				</label>
				{#if program && programCourses.length}
					<div class="chips" aria-label="Courses in {program.name}">
						{#each programCourses as code (code)}
							<button type="button" class="chip" onclick={() => searchCourse(code)}>{code}</button>
						{/each}
					</div>
				{/if}
			{:else}
				<p>Type a course code to see its sections, e.g. CMSC 12 or MATH 27.</p>
			{/if}
		</svelte:boundary>
		{#if planCourses.length}
			<div class="chips" aria-label="Courses in this plan">
				{#each planCourses as code (code)}
					<button type="button" class="chip" onclick={() => searchCourse(code)}>{code}</button>
				{/each}
			</div>
		{/if}
		<button type="button" class="primary" onclick={() => resetSearch(true)}
			><LineIcon name="List" size={16} /> Browse all courses</button
		>
		{#if onfind}
			<button type="button" class="link find" onclick={onfind}
				><LineIcon name="Sparkles" size={16} /> Find me a schedule</button
			>
		{/if}
	{:else if termId == null}
		<p role="status">Select a term to see its courses.</p>
	{:else if !browsing && courseCode !== query.trim()}
		<p role="status">Searching…</p>
	{:else if courseCode}
		{#key termId + ':' + courseCode}
			<svelte:boundary>
				{#snippet pending()}
					<p role="status">Searching…</p>
					{#each [0, 1, 2] as i (i)}<div class="skeleton card" aria-hidden="true"></div>{/each}
				{/snippet}
				{#snippet failed(error, reset)}
					<div class="card message" role="alert">
						<h3 class="error"><TriangleAlert size={18} /> Couldn’t load courses</h3>
						<p>Check your connection and try again. Your search is still here.</p>
						<button type="button" class="primary" onclick={reset}
							><RefreshCw size={16} /> Try again</button
						>
					</div>
				{/snippet}
				{@const courses = groupCourses(await plannerStore.classesByCourseCode(termId, courseCode))}
				{#if courses.length}
					<div class="results">
						<span role="status">{courses.length} {courses.length === 1 ? 'course' : 'courses'}</span
						>
						<button type="button" class="link" onclick={() => resetSearch(!browsing)}>
							<LineIcon name={browsing ? 'Close' : 'List'} size={16} />
							{browsing ? 'Clear' : 'Browse all'}
						</button>
					</div>
					{#each courses as course (course.key)}
						<div class="course-item card">
							<button
								type="button"
								class="course-item__header"
								aria-expanded={expanded.has(course.key)}
								onclick={() => toggleExpanded(course.key)}
							>
								<strong>{course.courseCode}</strong>
								<span
									>{course.offerings.length}
									{course.offerings.length === 1 ? 'section' : 'sections'}</span
								>
								<span class:expanded={expanded.has(course.key)}
									><LineIcon name="ChevronRight" size={16} /></span
								>
								{#if course.title}<span class="title"
										>{course.courseCode === 'HK 12'
											? stripHk12Title(course.title)
											: course.title}</span
									>{/if}
							</button>
							{#if expanded.has(course.key)}
								{#each course.offerings as offering (offering.key)}
									{@const key = offeringGroupKey(offering.courseCode, offering.section)}
									{@const added = plannerStore.addedKeys.has(key ?? '')}
									<div class="offering">
										<div class="choice">
											<strong>Section {offering.section}</strong>
											<button
												type="button"
												class="primary"
												class:added
												aria-pressed={added}
												aria-label={added
													? 'Remove ' + offering.courseCode + ' ' + offering.section + ' from plan'
													: undefined}
												onclick={() => togglePlan(offering, course)}
											>
												{#if added}<span aria-hidden="true">✓</span> Added{:else}<LineIcon
														name="Plus"
														size={16}
													/> Add{/if}
											</button>
										</div>
										{#each offeringParts(offering) as part, i (i)}
											{@const row = offering.sections[i]}
											<p>{part}</p>
											<AmisInstructor
												term={termId}
												course={offering.courseCode}
												section={row.section ?? ''}
												type={row.type ?? ''}
												initials={row.instructorInitials}
											/>
										{/each}
									</div>
								{/each}
							{/if}
						</div>
					{/each}
				{:else}
					<div class="card message" role="status">
						<h3><LineIcon name="Search" size={16} /> No matching courses</h3>
						<p>No courses match your search this term. Check the code or try a different term.</p>
						<button class="primary" type="button" onclick={() => resetSearch()}
							><LineIcon name="Close" size={16} /> Clear search</button
						>
					</div>
				{/if}
			</svelte:boundary>
		{/key}
	{/if}
	{#if recent}
		<div class="undo card">
			<LineIcon name="Check" size={16} />
			<span role="status">Added {recent.added.courseCode} {recent.added.section}</span>
			<button type="button" class="link" onclick={undoAdd}>Undo</button>
		</div>
	{/if}
</aside>

<style>
	.course-search {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 16px;
		color: var(--theme-text);
		font-size: 14px;
	}
	.heading,
	.results,
	.choice,
	.undo {
		display: flex;
		gap: 8px;
		justify-content: space-between;
		align-items: center;
	}
	.heading h2 {
		font-size: 24px;
		line-height: 32px;
		font-weight: 700;
	}
	button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		cursor: pointer;
		font-weight: 600;
		min-height: 32px;
		border-radius: 12px;
	}
	button:focus-visible,
	select:focus-visible,
	.course-search__box:focus-within {
		outline: 2px solid var(--theme-focus);
		outline-offset: -2px;
	}
	.link {
		color: var(--theme-accent-text);
		padding: 0 8px;
		flex: none;
	}
	.link:hover,
	.chip:hover,
	.chip[aria-pressed='true'] {
		background: var(--theme-accent-soft);
		color: var(--theme-accent-text);
	}
	.course-search__box {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 0 12px;
		height: 40px;
		border-radius: 12px;
		border: 1px solid var(--theme-border-strong);
		background: var(--theme-surface);
		color: var(--theme-text-2);
	}
	input {
		border: 0;
		outline: none;
		font-size: 16px;
		color: var(--theme-text);
		width: 100%;
		min-width: 0;
		height: 100%;
	}
	input::placeholder {
		color: var(--theme-text-2);
	}
	.program {
		font-weight: 600;
		color: var(--theme-text-2);
		margin-top: 8px;
	}
	select {
		display: block;
		width: 100%;
		font-size: 16px;
		color: var(--theme-text);
		background: var(--theme-surface);
		font-weight: 400;
		margin-top: 6px;
		border-radius: 12px;
		border: 1px solid var(--theme-border);
		height: 40px;
		padding: 0 8px;
	}
	.primary {
		background: var(--theme-accent-fill);
		color: white;
		min-height: 38px;
		width: 100%;
	}
	.primary:hover {
		filter: brightness(1.12);
	}
	.find {
		margin-top: -8px;
	}
	.chips,
	.letters {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.chip {
		background: var(--theme-surface);
		padding: 0 10px;
		min-width: 32px;
	}
	.card {
		background: var(--theme-surface);
		border-radius: 16px;
		box-shadow: var(--shadow-card, var(--shadow-md));
		padding: 0 16px;
	}
	.results {
		color: var(--theme-text-2);
		font-weight: 600;
		margin-bottom: -10px;
	}
	.course-item__header {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto 16px;
		gap: 8px 14px;
		padding: 16px 0;
		width: 100%;
		text-align: left;
		font-weight: 400;
		color: var(--theme-text-2);
	}
	.title {
		grid-column: 1/-1;
	}
	.expanded {
		transform: rotate(90deg);
	}
	strong,
	h3 {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 16px;
		font-weight: 600;
		line-height: 22px;
		color: var(--theme-text);
		overflow-wrap: anywhere;
	}
	.offering {
		border-top: 1px solid var(--theme-border);
		padding: 10px 0 22px;
	}
	.offering .primary {
		width: 90px;
		min-height: 36px;
		flex: none;
	}
	.offering .added {
		background: var(--theme-green-soft, #effdf4);
		color: var(--theme-green-text, var(--color-ok));
	}
	p {
		margin-top: 8px;
		color: var(--theme-text-2);
		line-height: 20px;
	}
	.undo {
		position: sticky;
		bottom: 6px;
		padding-block: 10px;
		font-weight: 600;
	}
	.undo span {
		margin-right: auto;
	}
	.message {
		padding: 18px 16px;
	}
	.message p {
		margin: 16px 0 28px;
	}
	.error {
		color: var(--theme-danger-text, var(--color-bad));
	}
	.skeleton {
		height: 84px;
		background: var(--theme-surface);
	}
	.skeleton::before,
	.skeleton::after {
		content: '';
		display: block;
		border-radius: 4px;
		height: 14px;
		margin-top: 18px;
		width: 48%;
		background: var(--theme-surface-3);
	}
	.skeleton::after {
		width: 78%;
	}
	@media (max-width: 359px) {
		.heading h2 {
			font-size: 20px;
		}
	}
</style>

<script lang="ts">
	import ImageDown from '@lucide/svelte/icons/image-down';
	import LineIcon from '#lib/components/map-chrome/LineIcon.svelte';
	import { fly } from 'svelte/transition';
	import { trapFocus } from '#lib/utils/focus-trap.js';
	import { fullScreenReveal } from '#lib/utils/motion.js';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { getFinalExams } from '#lib/functions/final-exams.remote.js';
	import {
		getFriendsStore,
		getPlannerStore,
		getSearchInfo,
		getTermStore,
		getToast
	} from '#lib/utils/context.js';
	import {
		COURSE_CHANGE_DISCLAIMER,
		isNoRoomNeededClassType,
		ROOM_SCHEDULE_SCOPE_NOTE
	} from '#lib/amis/room-scheduled-types.js';
	import { changeOfMatriculationLabel } from '#lib/utils/term/term-calendar.js';
	import { withTermQuery } from '#lib/utils/term/term-url.js';
	import { FINALS_SCOPE_NOTE } from '#lib/utils/final-exams/final-exams.js';
	import { isUnscheduled } from '#lib/utils/planner/conflicts.js';
	import {
		formatMinutesRange,
		formatScheduleShort,
		formatSectionType
	} from '#lib/utils/planner/format.js';
	import { buildPlanIcs } from '#lib/utils/planner/ics.js';
	import { renderPlanToPng } from '#lib/utils/planner/plan-image.js';
	import {
		encodeSharePlan,
		gradesimTakePayload,
		gradesimTakeUrl
	} from '#lib/utils/planner/share-codec.js';
	import FinalExamsList from '#lib/components/room/FinalExamsList.svelte';
	import TermSelector from '#lib/components/TermSelector.svelte';
	import GoogleCalendarIcon from '#lib/components/icons/GoogleCalendarIcon.svelte';
	import AmisInstructor from './AmisInstructor.svelte';
	import PlannerCourseSearch from './PlannerCourseSearch.svelte';
	import PlannerFindSchedule from './PlannerFindSchedule.svelte';
	import PlannerGrid from './PlannerGrid.svelte';
	import type { ClassOfferingGroup } from '#lib/utils/class-offering-groups.js';
	import type { ClassMapValue, FinalExamRow } from '#lib/utils/types.d.ts';
	import { onMount, tick, untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';

	const {
		embedded = false,
		externalProgram = '',
		onOpenGradeSim
	}: {
		embedded?: boolean;
		externalProgram?: string;
		onOpenGradeSim?: (payload: { term: number; codes: string[] }) => void;
	} = $props();

	const reducedMotion = new MediaQuery('(prefers-reduced-motion: reduce)');

	const phone = new MediaQuery('(max-width:719px)');
	const tablet = new MediaQuery('(min-width:720px) and (max-width:1023px)');
	const plannerStore = getPlannerStore();
	const friendsStore = getFriendsStore();
	const termGroups = $derived(
		friendsStore.memberships.filter((m) => m.termId === plannerStore.activeTermId)
	);
	const friendsHref = $derived(
		termGroups.length === 1
			? resolve(`map/planner/friends/${termGroups[0].code}`)
			: resolve('map/planner/friends')
	);
	const sharedPlanIds = $derived(
		new Set(termGroups.map((m) => friendsStore.planFor(m)?.id).filter(Boolean))
	);
	const termStore = getTermStore();
	const toastStore = getToast();
	const searchInfo = getSearchInfo();

	let screenEl = $state<HTMLDivElement | null>(null);

	const plan = $derived(plannerStore.activePlan);
	const termId = $derived(plan?.termId ?? null);
	// A string, so a plan write that keeps the same courses does not reload them.
	const courseKey = $derived(
		[...new Set((plan?.sections ?? []).map((s) => s.courseCode))].sort().join('\n')
	);
	const courseClasses = $derived(loadCourseClasses(termId, courseKey));
	const finals = $derived(loadFinals(termId, courseKey));

	async function loadCourseClasses(termId: number | null, courseKey: string) {
		const codes = courseKey ? courseKey.split('\n') : [];
		const results = await Promise.all(
			codes.map((code) =>
				termId == null
					? { code, rows: [] as ClassMapValue[], ok: false }
					: plannerStore.classesByCourseCode(termId, code).then(
							(rows) => ({ code, rows, ok: true }),
							() => ({ code, rows: [] as ClassMapValue[], ok: false })
						)
			)
		);
		const ok = results.filter((r) => r.ok);
		return {
			rows: ok.flatMap((r) => r.rows),
			fetchedCourses: new Set(ok.map((r) => r.code)),
			resolvedCourses: results.map((r) => r.code)
		};
	}

	async function loadFinals(termId: number | null, courseKey: string): Promise<FinalExamRow[]> {
		if (termId == null || !courseKey) return [];
		const results = await Promise.all(
			courseKey
				.split('\n')
				.map((courseCode) => getFinalExams({ termId, courseCode }).catch(() => []))
		);
		return results.flat();
	}

	// Write fresh rooms and times into the saved plan once per open.
	onMount(async () => {
		const current = plan?.id;
		const { rows, fetchedCourses } = await courseClasses;
		if (plan?.id === current && fetchedCourses.size > 0)
			plannerStore.refreshActivePlan(rows, fetchedCourses);
	});
	// Group a course's components (LEC + its lab/recit) so the list visually
	// links them as one enrollment unit. Excludes stale rows (shown separately).
	const courseGroups = $derived.by(() => {
		const byCourse = new Map<
			string,
			{
				courseCode: string;
				title: string | null;
				sections: NonNullable<typeof plan>['sections'];
			}
		>();
		for (const s of plan?.sections ?? []) {
			if (s.stale) continue;
			let g = byCourse.get(s.courseCode);
			if (!g) {
				g = {
					courseCode: s.courseCode,
					title: s.courseTitle ?? null,
					sections: []
				};
				byCourse.set(s.courseCode, g);
			}
			if (!g.title && s.courseTitle) g.title = s.courseTitle;
			g.sections.push(s);
		}
		for (const g of byCourse.values()) {
			g.sections.sort((a, b) => (a.type === 'LEC' ? 0 : 1) - (b.type === 'LEC' ? 0 : 1));
		}
		return [...byCourse.values()];
	});

	const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
	const conflictPairs = $derived.by(() => {
		const byPair = new Map<string, { label: string; days: string[]; range: string }>();
		for (const { a, b } of plannerStore.conflicts) {
			const key = `${a.courseCode} ${a.section}|${b.courseCode} ${b.section}`;
			let pair = byPair.get(key);
			if (!pair) {
				pair = {
					label: `${a.courseCode} ${a.section} overlaps ${b.courseCode} ${b.section}`,
					days: [],
					range: formatMinutesRange(Math.max(a.startMin, b.startMin), Math.min(a.endMin, b.endMin))
				};
				byPair.set(key, pair);
			}
			const day = DAY_NAMES[a.dayIndex] ?? '';
			if (!pair.days.includes(day)) pair.days.push(day);
		}
		return [...byPair.values()];
	});

	const unscheduled = $derived(
		(plan?.sections ?? []).filter(
			(s) => !s.stale && isUnscheduled(s) && !isNoRoomNeededClassType(s.type)
		)
	);
	const noRoomNeeded = $derived(
		(plan?.sections ?? []).filter(
			(s) => !s.stale && isUnscheduled(s) && isNoRoomNeededClassType(s.type)
		)
	);
	const staleSections = $derived((plan?.sections ?? []).filter((s) => s.stale));
	function planFinals(finals: FinalExamRow[]) {
		const sectionsByCourse = new Map<string, Set<string>>();
		for (const s of plan?.sections ?? []) {
			if (!sectionsByCourse.has(s.courseCode)) {
				sectionsByCourse.set(s.courseCode, new Set());
			}
			sectionsByCourse.get(s.courseCode)?.add(s.section);
		}
		return finals.filter(
			(exam) =>
				sectionsByCourse.has(exam.courseCode) &&
				(!exam.section || sectionsByCourse.get(exam.courseCode)?.has(exam.section))
		);
	}

	function swapSection(courseCode: string, toSections: ClassMapValue[]) {
		plannerStore.replaceCourse(courseCode, toSections);
	}

	function useSchedule(groups: ClassOfferingGroup[]) {
		for (const group of groups) swapSection(group.courseCode, group.sections);
		finder.close();
		searching = false;
		toastStore.show('Schedule applied', 'success');
	}

	function close() {
		if (!embedded) {
			goto(resolve('map'));
		} else if (window.parent !== window) {
			window.parent.postMessage({ type: 'ROOM_TBA_PLANNER_CLOSE' }, 'https://amis.uplb.edu.ph');
		} else {
			goto(resolve('map/planner'));
		}
	}

	async function openRoom(roomCode: string) {
		if (!roomCode) return;
		if (embedded) {
			const { rows } = await courseClasses;
			const roomId = rows.find((row) => row.roomCode === roomCode && row.roomId)?.roomId;
			if (roomId) {
				window.open(
					withTermQuery(`/map/rooms/${roomId}`, termStore.activeTermId),
					'_blank',
					'noopener,noreferrer'
				);
			}
			return;
		}
		searchInfo.updateQuery({
			type: 'result',
			category: 'room',
			value: roomCode
		});
		close();
	}

	async function copyShareLink() {
		if (!plan || !hasSchedule) return;
		const url = `${location.origin}/map/planner?plan=${encodeSharePlan(plan)}`;
		try {
			await navigator.clipboard.writeText(url);
			toastStore.show('Share link copied', 'success');
		} catch {
			toastStore.show("Couldn't copy the link", 'error');
		}
	}

	async function downloadIcs() {
		if (!plan || !hasSchedule) return;
		const term = termStore.activeTerm;
		const [{ rows }, exams] = await Promise.all([courseClasses, finals]);
		const ics = buildPlanIcs(plan, term ? { startsOn: term.startsOn, endsOn: term.endsOn } : null, {
			finals: planFinals(exams),
			roomIds: Object.fromEntries(
				[...rows, ...exams].flatMap((row) =>
					row.roomCode && row.roomId ? [[row.roomCode, row.roomId]] : []
				)
			)
		});
		const blob = new Blob([ics], { type: 'text/calendar' });
		const url = URL.createObjectURL(blob);
		const link = document.createElement('a');
		link.href = url;
		link.download = `${planFileSlug(plan.label)}-${plan.termId}.ics`;
		link.click();
		URL.revokeObjectURL(url);
	}

	let exportingImage = $state(false);

	async function saveAsImage() {
		if (!plan || !hasSchedule || exportingImage) return;
		exportingImage = true;
		try {
			const blob = await renderPlanToPng(plan, {
				termLabel: termStore.activeTerm?.label ?? null
			});
			const url = URL.createObjectURL(blob);
			const link = document.createElement('a');
			link.href = url;
			link.download = `${planFileSlug(plan.label)}-${plan.termId}.png`;
			link.click();
			URL.revokeObjectURL(url);
		} catch {
			toastStore.show("Couldn't create the image", 'error');
		} finally {
			exportingImage = false;
		}
	}

	function planFileSlug(label: string): string {
		return (
			label
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, '-')
				.replace(/^-+|-+$/g, '') || 'plan'
		);
	}

	const gradesimUrl = $derived(plan ? gradesimTakeUrl(plan) : null);

	// Share / calendar / image only make sense once something is scheduled; the
	// buttons stay visible but disabled before then so the affordance is known.
	const hasSchedule = $derived((plan?.sections ?? []).some((s) => !s.stale && !isUnscheduled(s)));

	const populated = $derived(!!plan?.sections.length);
	const changesUntil = $derived(changeOfMatriculationLabel(termStore.activeTermId));
	type PlanView = 'week' | 'list';
	const viewKey = $derived(plan ? 'room-tba:planner-view:' + plan.termId + ':' + plan.id : null);
	let planView = $derived.by((): PlanView => {
		if (viewKey && typeof window !== 'undefined') {
			try {
				if (sessionStorage.getItem(viewKey) === 'list') return 'list';
			} catch {
				// Storage may be unavailable in an embedded or private window.
			}
		}
		return 'week';
	});
	// Search belongs to the open plan, never to the saved Week/List preference.
	let searching = $derived.by(() => {
		void viewKey;
		return false;
	});
	const view = $derived(searching ? 'search' : planView);

	function selectView(next: PlanView) {
		planView = next;
		if (!viewKey) return;
		try {
			sessionStorage.setItem(viewKey, next);
		} catch {
			// The in-memory choice still works for this visit.
		}
	}

	let plansMenu: HTMLDetailsElement;
	let actionsMenu: HTMLDetailsElement;
	let finder: HTMLDialogElement;

	function dismissMenus(event?: Event) {
		if (
			!(event?.target instanceof Node && plansMenu?.contains(event.target)) &&
			!renaming &&
			plansMenu
		)
			plansMenu.open = false;
		if (!(event?.target instanceof Node && actionsMenu?.contains(event.target)) && actionsMenu)
			actionsMenu.open = false;
	}

	async function openSearch() {
		searching = true;
		await tick();
		screenEl?.querySelector<HTMLInputElement>('#planner-course-search')?.focus();
	}

	function backToPlan() {
		searching = false;
		tick().then(() => screenEl?.querySelector<HTMLButtonElement>('.add-class')?.focus());
	}

	let renaming = $derived.by(() => {
		void plan?.id;
		return false;
	});
	let renameDraft = $state('');

	function deletePlan(tabPlan: { id: string; label: string; sections: unknown[] }) {
		const count = tabPlan.sections.length;
		if (
			count > 0 &&
			!window.confirm(
				`Delete ${tabPlan.label}? Its ${count} ${count === 1 ? 'class' : 'classes'} will be removed from this device.`
			)
		) {
			return;
		}
		plannerStore.deletePlan(tabPlan.id);
	}

	function onEscape() {
		if (finder?.open) {
			finder.close();
			return;
		}
		if (!renaming && (actionsMenu?.open || plansMenu?.open)) {
			const target = actionsMenu?.open ? actionsMenu : plansMenu;
			dismissMenus();
			target?.querySelector('summary')?.focus();
			return;
		}
		const el = document.activeElement;
		if (el instanceof HTMLInputElement && screenEl?.contains(el)) {
			if (renaming) {
				renaming = false;
			} else if (el.type === 'search' && el.value) {
				el.value = '';
				el.dispatchEvent(new Event('input', { bubbles: true }));
			} else {
				el.blur();
			}
			return;
		}
		if (view === 'search') backToPlan();
		else close();
	}

	async function startRename(tabPlan?: { id: string; label: string }) {
		const target = tabPlan ?? plan;
		if (!target) return;
		if (plan?.id !== target.id) {
			plannerStore.selectPlan(target.id);
			// Switching plans clears renaming; wait a tick before enabling it.
			await tick();
		}
		renameDraft = target.label;
		renaming = true;
	}

	function commitRename() {
		if (!plan || !renaming) return;
		plannerStore.renamePlan(plan.id, renameDraft);
		renaming = false;
	}

	function onRenameKeydown(event: KeyboardEvent) {
		if (event.key === 'Enter') commitRename();
		else if (event.key === 'Escape') renaming = false;
	}

	// Focus + select the rename field the moment it appears.
	function autofocus(node: HTMLInputElement) {
		node.focus();
		node.select();
	}

	let initialized = $state(false);
	onMount(async () => {
		await termStore.init();
		plannerStore.init();
		initialized = true;
	});

	$effect(() => {
		if (initialized && termStore.activeTermId != null)
			untrack(plannerStore.ensurePlanForActiveTerm);
	});

	$effect(() => {
		if (!screenEl) return;
		if (embedded) return trapFocus(screenEl, { onEscape });
		// The page shares navigation with the map. Only the embedded dialog owns Tab.
		const root = screenEl;
		const handleKey = (event: KeyboardEvent) => {
			if (event.key !== 'Escape' || event.defaultPrevented) return;
			event.stopPropagation();
			onEscape();
		};
		root.addEventListener('keydown', handleKey);
		return () => root.removeEventListener('keydown', handleKey);
	});
</script>

<svelte:window onpointerdown={dismissMenus} onfocusin={dismissMenus} />

{#snippet gradeSim()}
	<a
		class="action gradesim"
		href={gradesimUrl ?? 'https://gradesim.uplb.tools'}
		target="_blank"
		rel="external noopener"
		onclick={(event) => {
			const payload = embedded && onOpenGradeSim && plan ? gradesimTakePayload(plan) : null;
			if (!payload) return;
			event.preventDefault();
			onOpenGradeSim?.(payload);
		}}
	>
		<LineIcon name="External" size={16} />
		<span>{gradesimUrl ? 'Open in GradeSim' : 'Open GradeSim'}</span>
	</a>
{/snippet}

{#snippet addClass()}
	<button type="button" class="action primary add-class" onclick={openSearch}
		><LineIcon name="Plus" size={16} /> Add a class</button
	>
{/snippet}

{#snippet findSchedule()}
	<button type="button" class="action find-schedule" onclick={() => finder.showModal()}>
		<LineIcon name="Sparkles" size={16} />
		<span class="full">Find me a schedule</span><span class="short">Find schedule</span>
	</button>
{/snippet}

{#snippet legend()}
	<div class="legend" aria-label="Block colors">
		<span><i style="background:var(--lec)"></i> Lecture</span>
		<span><i style="background:var(--lab)"></i> Lab</span>
		<span><i style="background:var(--rec)"></i> Recitation</span>
	</div>
{/snippet}

{#snippet grid(rows: ClassMapValue[], resolved: string[])}
	<PlannerGrid
		sections={plan?.sections ?? []}
		conflicts={plannerStore.conflicts}
		alternatives={rows}
		resolvedAlternativeCourses={resolved}
		{embedded}
		onremove={plannerStore.removeOffering}
		onopenroom={openRoom}
		onswap={swapSection}
	/>
{/snippet}

<div
	bind:this={screenEl}
	class="planner-screen"
	class:embedded
	role={embedded ? 'dialog' : 'region'}
	aria-modal={embedded || undefined}
	aria-label="Class Planner"
	in:fly={fullScreenReveal(reducedMotion.current)}
>
	<header class="planner-header">
		<div class="plan-choice">
			{#if embedded}
				<button class="action square" type="button" aria-label="Close planner" onclick={close}
					><LineIcon name="Close" size={16} /></button
				>
			{/if}
			<details class="menu plans" bind:this={plansMenu}>
				<summary aria-label="Choose or manage plans">
					<span class="truncate"
						>{plan?.label === 'Untitled Plan 1' && plannerStore.plansForTerm.length === 1
							? 'My classes'
							: plan?.label || 'My classes'}</span
					>
					<LineIcon name="ChevronDown" size={16} />
				</summary>
				<div class="popover">
					<div role="tablist" aria-label="Plans">
						{#each plannerStore.plansForTerm as tabPlan (tabPlan.id)}
							<div class="plan-row" class:active={tabPlan.id === plan?.id}>
								{#if renaming && tabPlan.id === plan?.id}
									<input
										bind:value={renameDraft}
										onkeydown={onRenameKeydown}
										onblur={commitRename}
										use:autofocus
										aria-label="Rename plan"
										maxlength="40"
									/>
								{:else}
									<button
										type="button"
										class="plan-name"
										role="tab"
										aria-selected={tabPlan.id === plan?.id}
										onclick={() => {
											plannerStore.selectPlan(tabPlan.id);
											dismissMenus();
										}}
									>
										<span class="truncate">{tabPlan.label}</span>
										{#if sharedPlanIds.has(tabPlan.id)}<LineIcon name="Friends" size={16} /><span
												class="sr-only">Shared with friends</span
											>{/if}
									</button>
									<button
										type="button"
										aria-label="Rename {tabPlan.label}"
										onclick={() => startRename(tabPlan)}><LineIcon name="Edit" size={16} /></button
									>
									<button
										type="button"
										aria-label="Duplicate {tabPlan.label}"
										onclick={() => plannerStore.duplicatePlan(tabPlan.id)}
										><LineIcon name="Copy" size={16} /></button
									>
									<button
										type="button"
										aria-label="Delete {tabPlan.label}"
										onclick={() => deletePlan(tabPlan)}><LineIcon name="Delete" size={16} /></button
									>
								{/if}
							</div>
						{/each}
					</div>
					<button
						class="action"
						type="button"
						onclick={() => {
							plannerStore.createPlan();
							dismissMenus();
						}}><LineIcon name="Plus" size={16} /> New plan</button
					>
				</div>
			</details>
		</div>
		{#if termStore.terms.length > 0}
			<div class="term"><TermSelector variant="chip" /></div>
		{/if}
		{#if populated && view !== 'search'}
			<div role="group" aria-label="Plan view" class="views">
				<button type="button" aria-pressed={view === 'week'} onclick={() => selectView('week')}
					>Week</button
				>
				<button type="button" aria-pressed={view === 'list'} onclick={() => selectView('list')}
					>List</button
				>
			</div>
		{/if}
		<div class="tools">
			{#if !embedded}
				<a
					class="action friends"
					href={friendsHref}
					aria-label="Friends"
					title="See when your friends are free"
				>
					<LineIcon name="Friends" size={18} /> <span>Friends</span>
				</a>
			{/if}
			<details class="menu more" bind:this={actionsMenu}>
				<summary class="action square" aria-label="More plan actions"
					><LineIcon name="More" size={20} /></summary
				>
				<div class="popover">
					<button
						type="button"
						class="action"
						onclick={copyShareLink}
						disabled={!hasSchedule}
						aria-label="Share plan"><LineIcon name="Share" size={16} /> Share plan</button
					>
					<button
						type="button"
						class="action"
						onclick={downloadIcs}
						disabled={!hasSchedule}
						title="Download an .ics file"
					>
						<GoogleCalendarIcon size={16} /> Add to Google Calendar
					</button>
					<button
						type="button"
						class="action"
						onclick={saveAsImage}
						disabled={!hasSchedule || exportingImage}
					>
						<ImageDown size={16} />{exportingImage ? 'Saving…' : 'Save image'}
					</button>
					{#if !populated || view === 'search' || phone.current}
						{@render gradeSim()}
					{/if}
					{#if !embedded}<button type="button" class="action" onclick={close}
							><LineIcon name="Back" size={16} />Back to map</button
						>{/if}
				</div>
			</details>
			{#if populated && view !== 'search' && !phone.current}{@render addClass()}{/if}
		</div>
	</header>

	<div
		class="workspace"
		data-view={populated ? view : 'search'}
		class:searching={view === 'search'}
	>
		{#if !populated || view === 'search'}
			<div class="search-area">
				{#key termStore.activeTermId}
					<PlannerCourseSearch
						{externalProgram}
						onfind={() => finder.showModal()}
						onback={backToPlan}
						onsearch={(active) => {
							if (active) searching = true;
							else if (!populated) searching = false;
						}}
					/>
				{/key}
			</div>
		{/if}
		{#if !populated}
			<div class="empty">
				<img class="light" src="/ui/no-classes-light.svg" alt="" />
				<img class="dark" src="/ui/no-classes-dark.svg" alt="" />
				<strong>No classes yet</strong>
				<p>Choose a course and section to see your weekly schedule.</p>
			</div>
		{:else}
			<div class="grid-area">
				{#key plan?.id}
					<svelte:boundary>
						{#snippet pending()}{@render grid([], [])}{/snippet}
						{@const classes = await courseClasses}
						{@render grid(classes.rows, classes.resolvedCourses)}
					</svelte:boundary>
				{/key}
			</div>
			{#if view !== 'search'}
				<section class="side" aria-label="Plan details">
					<div class="classes">
						<div class="status">
							<h2>Classes</h2>
							{#if conflictPairs.length}
								<span class="badge" role="status"
									>{conflictPairs.length} conflict{conflictPairs.length === 1 ? '' : 's'}</span
								>
							{:else}
								<span class="badge clear" role="status"
									><LineIcon name="Check" size={14} />No conflicts</span
								>
							{/if}
						</div>
						{#if conflictPairs.length}
							<ul class="planner-conflicts">
								{#each conflictPairs as pair (pair.label)}
									<li><strong>{pair.label}</strong>, {pair.days.join('/')} {pair.range}</li>
								{/each}
							</ul>
						{/if}
						{#each courseGroups as group (group.courseCode)}
							<details class="offering">
								<summary>
									<span class="planner-offering__course"
										>{group.courseCode}
										{formatSectionType(group.sections[0].type)}
										{group.sections[0].section}</span
									>
									{#each group.sections as part (part.type + part.section)}
										<span class="meeting"
											>{part.schedule?.length
												? part.schedule.map(formatScheduleShort).join(', ')
												: 'TBA'}{part.roomCode ? ' · ' + part.roomCode : ''}</span
										>
									{/each}
									<span class="chevron"><LineIcon name="ChevronRight" size={16} /></span>
								</summary>
								{#if group.title}<strong>{group.title}</strong>{/if}
								<ul class="planner-offering__parts">
									{#each group.sections as s (s.type + s.section)}
										<li
											class="flex flex-col gap-1 py-1 pr-0 pl-2 text-[0.8125rem] [@media(max-width:640px)]:text-[0.875rem]"
										>
											<div class="flex flex-wrap items-baseline gap-x-2 gap-y-0">
												<span class="planner-offering__part-type min-w-[2.4rem] font-bold">
													{formatSectionType(s.type)}
												</span>
												<span class="planner-offering__part-section">
													{s.section}
												</span>
												<span class="planner-offering__part-time">
													{(s.schedule ?? []).map(formatScheduleShort).join(', ')}{s.roomCode
														? ` in ${s.roomCode}`
														: isNoRoomNeededClassType(s.type)
															? ' (no room needed)'
															: ' (room TBA)'}
												</span>
											</div>
											<AmisInstructor
												term={plan?.termId ?? null}
												course={s.courseCode}
												section={s.section}
												type={s.type}
												initials={s.instructorInitials}
											/>
											<input
												type="text"
												class="planner-offering__part-note m-0 box-border w-full px-0 py-1 text-[0.8125rem] placeholder:italic focus:outline-none [@media(max-width:640px)]:min-h-9 [@media(max-width:640px)]:text-[0.9375rem]"
												placeholder="Professor (e.g. Dr. Santos)"
												aria-label="Professor for {group.courseCode} {s.type} {s.section}"
												value={s.note ?? ''}
												oninput={(e) =>
													plannerStore.updateSectionNote(
														s.courseCode,
														s.section,
														s.type ?? 'Class',
														e.currentTarget.value
													)}
											/>
										</li>
									{/each}
								</ul>
								<button
									type="button"
									class="action remove"
									onclick={() =>
										plannerStore.removeOffering(group.courseCode, group.sections[0].section)}
									>Remove</button
								>
							</details>
						{/each}
						{#if unscheduled.length > 0}
							<h2
								class="planner-side__heading mx-0 mt-3 mb-1.5 text-[0.875rem] font-bold first:mt-0 [@media(max-width:640px)]:text-[0.9375rem]"
							>
								Unscheduled (TBA)
							</h2>
							<ul
								class="planner-plain-list m-0 flex list-none flex-col gap-1 p-0 text-[0.875rem] [@media(max-width:640px)]:gap-1.5 [@media(max-width:640px)]:text-[0.9375rem]"
							>
								{#each unscheduled as s (s.courseCode + s.section + s.type)}
									<li>{s.courseCode} {s.type} {s.section}</li>
								{/each}
							</ul>
						{/if}

						{#if noRoomNeeded.length > 0}
							<h2
								class="planner-side__heading mx-0 mt-3 mb-1.5 text-[0.875rem] font-bold first:mt-0 [@media(max-width:640px)]:text-[0.9375rem]"
							>
								No room needed
							</h2>
							<ul
								class="planner-plain-list m-0 flex list-none flex-col gap-1 p-0 text-[0.875rem] [@media(max-width:640px)]:gap-1.5 [@media(max-width:640px)]:text-[0.9375rem]"
							>
								{#each noRoomNeeded as s (s.courseCode + s.section + s.type)}
									<li>{s.courseCode} {s.type} {s.section}</li>
								{/each}
							</ul>
						{/if}

						{#if staleSections.length > 0}
							<h2
								class="planner-side__heading mx-0 mt-3 mb-1.5 text-[0.875rem] font-bold first:mt-0 [@media(max-width:640px)]:text-[0.9375rem]"
							>
								Not offered this term
							</h2>
							<ul
								class="planner-plain-list planner-plain-list--stale m-0 flex list-none flex-col gap-1 p-0 text-[0.875rem] [@media(max-width:640px)]:gap-1.5 [@media(max-width:640px)]:text-[0.9375rem]"
							>
								{#each staleSections as s (s.courseCode + s.section + s.type)}
									<li>{s.courseCode} {s.type} {s.section}</li>
								{/each}
							</ul>
						{/if}

						<svelte:boundary>
							{@const exams = planFinals(await finals)}
							{#if exams.length > 0}
								<h2
									class="planner-side__heading mx-0 mt-3 mb-1.5 text-[0.875rem] font-bold first:mt-0 [@media(max-width:640px)]:text-[0.9375rem]"
								>
									Final exams
								</h2>
								<FinalExamsList {exams} showRoom={true} />
								<p
									class="planner-finals-note mx-0 mt-1.5 mb-0 text-[0.75rem] [@media(max-width:640px)]:text-[0.875rem]"
								>
									{FINALS_SCOPE_NOTE}
								</p>
							{/if}
						</svelte:boundary>
						{@render legend()}
					</div>
					<button type="button" class="action search-link" onclick={openSearch}
						><LineIcon name="Search" size={16} /> Search courses</button
					>
					{#if !phone.current && !tablet.current}{@render findSchedule()}{@render gradeSim()}{/if}
					<p class="hint">
						Select a class for its room. Drag it to a dashed block to switch sections.
					</p>
				</section>
				<div class="week-info">
					{@render legend()}
					{#if conflictPairs.length}
						<button class="badge" type="button" onclick={() => selectView('list')}
							>View {conflictPairs.length} conflict{conflictPairs.length === 1 ? '' : 's'}</button
						>
					{:else if unscheduled.length || staleSections.length || noRoomNeeded.length}
						<button class="badge" type="button" onclick={() => selectView('list')}
							>Review classes</button
						>
					{/if}
				</div>
			{/if}
		{/if}
	</div>
	<details class="notice">
		<summary>
			<LineIcon name="Info" size={16} />
			{changesUntil
				? 'Course changes until ' + changesUntil.replace(/^([A-Za-z]{3})[a-z]+ /, '$1 ')
				: 'Course changes and saving'}
			<LineIcon name="ChevronDown" size={14} />
		</summary>
		<div class="notice-copy">
			<p>{COURSE_CHANGE_DISCLAIMER}{changesUntil ? ' (' + changesUntil + ')' : ''}</p>
			<p>
				Plans save automatically on this device. Use <strong>Share plan</strong> to copy a link or
				<strong>Friends</strong> to compare schedules with a group.
			</p>
			<p>
				<strong>Why a class may be missing from your day's stops.</strong>
				{ROOM_SCHEDULE_SCOPE_NOTE}
			</p>
			<div data-amis-connect data-term={plan?.termId ?? termStore.activeTermId}>
				<a class="underline" href="https://gradesim.uplb.tools" target="_blank" rel="noopener"
					>Install GradeSim to see professors from your AMIS session.</a
				>
				Imported names stay on this device.
			</div>
		</div>
	</details>
	{#if populated && view !== 'search'}
		<div class="footer-actions">
			{#if phone.current || tablet.current}{@render findSchedule()}{/if}
			{#if phone.current}{@render addClass()}{:else if tablet.current}{@render gradeSim()}{/if}
		</div>
	{/if}
	<dialog bind:this={finder} aria-label="Find me a schedule">
		<button
			class="action square close"
			type="button"
			aria-label="Close schedule finder"
			onclick={() => finder.close()}><LineIcon name="Close" size={16} /></button
		>
		{#if courseGroups.length > 1}
			<svelte:boundary>
				{#snippet pending()}<p role="status">Loading classes…</p>{/snippet}
				{@const classes = await courseClasses}
				<PlannerFindSchedule
					rows={classes.rows}
					courseCodes={courseGroups.map((g) => g.courseCode)}
					onpick={useSchedule}
				/>
			</svelte:boundary>
		{:else}
			<h2>Find me a schedule</h2>
			<p>
				Add at least two courses to compare section combinations and find a schedule without
				overlaps.
			</p>
			<button
				class="action primary"
				type="button"
				onclick={() => {
					finder.close();
					openSearch();
				}}>Add a class</button
			>
		{/if}
	</dialog>
</div>

<style>
	.planner-screen {
		--lec: #dbeafe;
		--lec-line: #1e40af;
		--lab: #dcfce7;
		--lab-line: #166534;
		--rec: #ffedd5;
		--rec-line: #9a3412;
		--panel: var(--theme-surface);
		--muted: var(--theme-text-2);
		--accent: var(--theme-accent-text);
		--shadow: var(--shadow-card, var(--shadow-md));
		pointer-events: auto;
		display: flex;
		flex: 1;
		flex-direction: column;
		align-self: stretch;
		min-width: 0;
		min-height: 0;
		overflow: auto;
		background: var(--color-page);
		padding: 18px clamp(24px, 3.33vw, 64px) 12px;
		color: var(--theme-text);
		font-size: 14px;
		line-height: 1.4;
		overscroll-behavior: contain;
	}
	:global([data-theme='dark']) .planner-screen {
		--lec: #1e3a8a;
		--lec-line: #bfdbfe;
		--lab: #14532d;
		--lab-line: #bbf7d0;
		--rec: #7c2d12;
		--rec-line: #fed7aa;
	}
	.planner-screen.embedded {
		height: 100%;
		width: 100%;
	}
	button,
	.action,
	summary {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		cursor: pointer;
		font-size: 14px;
		font-weight: 600;
		min-width: 0;
		color: inherit;
		text-decoration: none;
		list-style: none;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	button:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}
	:is(button, a, summary, input):focus-visible {
		outline: 2px solid var(--theme-focus);
		outline-offset: -2px;
	}
	button:hover:not(:disabled),
	.action:hover,
	summary:hover {
		color: var(--accent);
	}
	.action {
		background: var(--panel);
		border-radius: 12px;
		height: 38px;
		padding: 0 14px;
	}
	.action.square {
		width: 38px;
		padding: 0;
	}
	.action.primary {
		background: var(--theme-accent-fill);
		color: white;
	}
	.action.primary:hover {
		filter: brightness(1.1);
	}
	.planner-header {
		position: relative;
		display: flex;
		gap: 32px;
		align-items: center;
		flex: none;
		margin-bottom: 20px;
		min-width: 0;
	}
	.plan-choice,
	.tools {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}
	.plan-choice {
		max-width: 28%;
	}
	.tools {
		margin-left: auto;
		flex: none;
	}
	.tools .primary {
		width: 136px;
	}
	.plans {
		min-width: 0;
	}
	.plans summary {
		display: flex;
		justify-content: start;
		min-height: 38px;
		font-size: 20px;
		font-weight: 600;
	}
	.menu .popover {
		position: absolute;
		z-index: 20;
		top: 44px;
		overflow: auto;
		max-height: min(70dvh, 440px);
		padding: 8px;
		background: var(--panel);
		box-shadow: var(--shadow-lg);
		border-radius: 16px;
	}
	.plans .popover {
		left: 0;
		width: min(100%, 360px);
	}
	.more .popover {
		right: 0;
		width: min(100%, 260px);
	}
	.popover .action {
		width: 100%;
		justify-content: flex-start;
	}
	.popover .action:hover,
	.plan-row.active {
		color: var(--accent);
		background: var(--theme-accent-soft);
	}
	.plan-row {
		display: flex;
		gap: 2px;
		align-items: center;
		padding: 4px;
		border-radius: 12px;
	}
	.plan-row button {
		height: 32px;
		width: 32px;
		flex: none;
	}
	.plan-row input {
		border-radius: 8px;
		min-width: 0;
		width: 100%;
		height: 38px;
		color: var(--theme-text);
		background: var(--panel);
		font-size: 16px;
		padding: 0 8px;
	}
	.plan-row .plan-name {
		flex: 1;
		padding: 0 6px;
		justify-content: start;
	}
	.term {
		min-width: 0;
	}
	.term :global(.term-filter-chip__button.map-chrome-chip) {
		height: 36px;
		min-height: 36px;
		max-width: 100%;
		border-radius: 12px;
		gap: 8px;
		border: 0;
		background: var(--panel);
		color: var(--theme-text);
		box-shadow: none;
		font: inherit;
		font-weight: 600;
		padding: 0 10px;
	}
	.term :global(.term-filter-chip__button > svg:first-child) {
		display: none;
	}
	.term :global(.term-filter-chip__button > span) {
		max-width: none;
	}
	.views {
		display: flex;
		align-items: stretch;
		flex: none;
		height: 36px;
		padding: 3px;
		background: var(--theme-surface-3);
		border-radius: 12px;
	}
	.views button {
		padding: 0 14px;
		color: var(--muted);
		border-radius: 9px;
	}
	.views button[aria-pressed='true'] {
		background: var(--panel);
		color: var(--theme-text);
	}
	.workspace {
		min-height: 240px;
		min-width: 0;
		flex: 1;
		display: grid;
		gap: 32px;
		grid-template-columns: minmax(0, 1fr) clamp(300px, 23.5vw, 380px);
		grid-template-rows: minmax(0, 1fr);
	}
	.grid-area,
	.search-area,
	.side {
		min-height: 0;
		min-width: 0;
	}
	.workspace[data-view='search'] {
		grid-template-columns: minmax(360px, 34%) minmax(0, 1fr);
		gap: 28px;
	}
	.search-area,
	.side {
		overflow-y: auto;
		overscroll-behavior: contain;
		margin: -10px;
		padding: 10px;
	}
	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 8px;
		text-align: center;
		background: var(--panel);
		box-shadow: var(--shadow);
		border-radius: 16px;
	}
	.empty img {
		width: 170px;
		height: 128px;
		margin-bottom: 8px;
	}
	.empty .dark,
	:global([data-theme='dark']) .empty .light {
		display: none;
	}
	:global([data-theme='dark']) .empty .dark {
		display: block;
	}
	.empty strong {
		font-size: 16px;
		font-weight: 600;
	}
	.empty p {
		max-width: 312px;
		color: var(--muted);
	}
	.side {
		display: flex;
		gap: 10px;
		flex-direction: column;
	}
	.side > * {
		flex: none;
	}
	.classes {
		background: var(--panel);
		box-shadow: var(--shadow);
		border-radius: 24px;
		padding: 20px;
	}
	.status,
	.legend,
	.legend span,
	.badge {
		display: flex;
		align-items: center;
		gap: 4px;
	}
	.status {
		justify-content: space-between;
		margin-bottom: 14px;
	}
	h2 {
		font-weight: 600;
		font-size: 20px;
	}
	.badge {
		font-size: 12px;
		line-height: 20px;
		border-radius: 99px;
		padding: 3px 8px;
		color: var(--color-bad);
		background: var(--theme-accent-soft);
	}
	.badge.clear {
		color: var(--theme-green-text, var(--color-ok));
		background: var(--theme-green-soft, #effdf4);
	}
	.planner-conflicts {
		color: var(--color-bad);
		margin-bottom: 12px;
	}
	.offering summary {
		display: flex;
		position: relative;
		align-items: start;
		flex-direction: column;
		gap: 3px;
		padding: 11px 24px 11px 8px;
		border-radius: 12px;
	}
	.offering summary:hover {
		background: var(--theme-surface-2);
	}
	.planner-offering__course {
		font-size: 16px;
	}
	.meeting,
	.hint {
		color: var(--muted);
		font-weight: 400;
	}
	.chevron {
		position: absolute;
		right: 4px;
		top: calc(50% - 8px);
		display: flex;
	}
	.offering[open] .chevron {
		transform: rotate(90deg);
	}
	.offering[open] {
		padding-bottom: 10px;
	}
	.offering > strong {
		display: block;
		margin: 4px 8px;
	}
	.planner-offering__parts {
		border-left: 2px solid var(--theme-border);
		margin: 8px;
	}
	.planner-offering__part-note {
		border-bottom: 1px dashed var(--theme-border-strong);
	}
	.remove {
		color: var(--color-bad);
		background: var(--theme-accent-soft);
	}
	.planner-side__heading {
		font-size: 16px;
	}
	.planner-finals-note,
	.planner-plain-list {
		color: var(--muted);
	}
	.classes .legend {
		border-top: 1px solid var(--theme-border);
		padding-top: 16px;
		margin-top: 16px;
	}
	.legend {
		gap: 16px;
		font-size: 14px;
		color: var(--muted);
		line-height: 20px;
	}
	.legend i {
		width: 14px;
		height: 14px;
		border: 1px solid var(--theme-border-strong);
		border-radius: 4px;
	}
	.search-link {
		height: 40px;
		justify-content: start;
		gap: 10px;
		font-weight: 400;
		font-size: 16px;
		color: var(--muted);
		border: 1px solid var(--theme-border-strong);
		margin: 16px 0 6px;
	}
	.hint {
		padding: 16px 4px;
	}
	.notice {
		position: relative;
		flex: none;
		align-self: center;
		margin: 8px calc(clamp(300px, 23.5vw, 380px) + 32px) 0 0;
	}
	.notice summary {
		display: flex;
		color: var(--muted);
		font-size: 12px;
		font-weight: 500;
		min-height: 32px;
		gap: 6px;
	}
	.notice-copy {
		position: absolute;
		bottom: 36px;
		left: 50%;
		transform: translateX(-50%);
		width: min(460px, 100vw - 32px);
		max-height: 50dvh;
		overflow: auto;
		background: var(--panel);
		border-radius: 16px;
		box-shadow: var(--shadow-lg);
		padding: 16px;
		z-index: 10;
	}
	.notice-copy p {
		margin-bottom: 12px;
	}
	.footer-actions,
	.week-info,
	.short {
		display: none;
	}
	dialog {
		margin: auto;
		color: var(--theme-text);
		background: var(--panel);
		border: 0;
		border-radius: 24px;
		width: min(520px, 100vw - 16px);
		max-height: 85dvh;
		padding: 20px;
		box-shadow: var(--shadow-lg);
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 0.38);
	}
	dialog p {
		margin: 20px 0;
	}
	dialog .close {
		float: right;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		background: var(--theme-surface-2);
	}
	dialog :global(.find) {
		font-size: 14px;
	}
	dialog :global(.find__summary) {
		font-size: 18px;
	}
	@media (min-width: 1024px) {
		.workspace[data-view='list'] {
			display: block;
			max-width: 840px;
			width: 100%;
			align-self: center;
		}
		.workspace[data-view='list'] .grid-area {
			display: none;
		}
		.workspace[data-view='list'] .side {
			height: 100%;
		}
		.workspace[data-view='list'] + .notice {
			margin-right: 0;
		}
		.workspace[data-view='search'] + .notice {
			margin-right: 0;
		}
	}
	@media (max-width: 1023px) {
		.planner-screen {
			padding: 18px 24px 16px;
		}
		.planner-header {
			gap: 10px;
		}
		.plan-choice {
			max-width: 20%;
		}
		.planner-header .term {
			margin-inline: auto;
		}
		.friends {
			width: 38px;
			padding: 0;
		}
		.friends span {
			display: none;
		}
		.workspace {
			display: flex;
			flex-direction: column;
			gap: 12px;
		}
		.workspace[data-view='search'] {
			display: grid;
			grid-template-columns: minmax(280px, 42%) minmax(0, 1fr);
			gap: 20px;
		}
		.workspace[data-view='search'] .grid-area {
			display: none;
		}
		.workspace[data-view='search'].searching:has(.grid-area) {
			display: block;
			overflow-y: auto;
			max-width: 600px;
			align-self: center;
			width: 100%;
		}
		.workspace[data-view='week'] .side,
		.workspace[data-view='list'] .grid-area,
		.workspace[data-view='list'] .week-info {
			display: none;
		}
		.grid-area,
		.side {
			flex: 1;
		}
		.week-info {
			display: flex;
			align-items: center;
			justify-content: space-between;
		}
		.notice {
			margin: 6px 0 0;
		}
		.workspace[data-view='week'] + .notice {
			margin-top: -26px;
		}
		.workspace[data-view='week']:has(.week-info .badge) + .notice {
			margin-top: 4px;
		}
		.footer-actions {
			margin-top: 6px;
			display: flex;
			gap: 8px;
			justify-content: space-between;
		}
		.footer-actions .action {
			width: 212px;
		}
		.footer-actions .add-class,
		.side .gradesim,
		.side .find-schedule,
		.side .search-link,
		.hint {
			display: none;
		}
	}
	@media (max-width: 719px) {
		.planner-screen {
			padding: calc(12px + env(safe-area-inset-top, 0px)) 16px 4px;
		}
		.planner-header {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
			grid-template-rows: 38px auto;
			gap: 6px 8px;
			margin-bottom: 12px;
		}
		.plan-choice {
			max-width: none;
		}
		.tools {
			grid-area: 1/2;
		}
		.planner-header .term {
			grid-area: 2/1/3/-1;
			justify-self: start;
			margin: 0;
			max-width: 100%;
		}
		.planner-header:has(.views) .term {
			max-width: calc(100% - 128px);
		}
		.views {
			grid-area: 2/2;
			justify-self: end;
		}
		.friends {
			width: auto;
			padding: 0 14px;
		}
		.friends span {
			display: inline;
		}
		.tools .primary,
		.footer-actions .gradesim {
			display: none;
		}
		.workspace[data-view='search'] {
			display: flex;
			flex-direction: column;
			gap: 0;
			overflow-y: auto;
			margin: -10px;
			padding: 22px 10px 10px;
		}
		.workspace[data-view='search'].searching:has(.grid-area) {
			display: flex;
			align-self: stretch;
			width: auto;
			max-width: none;
		}
		.workspace[data-view='search'] .search-area {
			flex: none;
			overflow: visible;
			margin: 0;
			padding: 0;
		}
		.empty {
			flex: none;
			gap: 8px;
			margin-top: 32px;
			background: transparent;
			box-shadow: none;
		}
		.empty img {
			width: 155px;
			height: 116px;
			margin-bottom: 0;
		}
		.searching .empty {
			display: none;
		}
		.workspace[data-view='week'] + .notice,
		.notice {
			margin: 6px 0;
		}
		.workspace {
			gap: 10px;
		}
		.week-info {
			flex-wrap: wrap;
			gap: 6px;
		}
		.week-info .badge {
			min-height: 32px;
		}
		.footer-actions {
			margin-top: 4px;
		}
		.footer-actions .action {
			flex: 1;
			padding: 0 6px;
		}
		.footer-actions .find-schedule {
			background: var(--theme-surface-3);
		}
		.find-schedule :global(span[aria-hidden='true']) {
			display: none;
		}
		.footer-actions .add-class {
			display: inline-flex;
		}
	}
	@media (max-width: 359px) {
		.planner-screen {
			padding-inline: 12px;
		}
		.full {
			display: none;
		}
		.short {
			display: inline;
		}
		.legend {
			gap: 10px;
		}
		.views button {
			padding-inline: 10px;
		}
		.planner-header:has(.views) .term {
			max-width: calc(100% - 114px);
			font-size: 12px;
		}
		.term :global(.term-filter-chip__button.map-chrome-chip) {
			padding-inline: 8px;
			gap: 4px;
		}
		.embedded .friends span {
			display: none;
		}
	}
	@media (max-height: 540px) {
		.planner-screen {
			padding-top: 8px;
		}
		.workspace {
			min-height: 270px;
		}
	}
</style>

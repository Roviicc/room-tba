<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Info from '@lucide/svelte/icons/info';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Search from '@lucide/svelte/icons/search';
	import X from '@lucide/svelte/icons/x';
	import { onMount } from 'svelte';
	import { fly } from 'svelte/transition';
	import { MediaQuery } from 'svelte/reactivity';
	import { getFinalExams } from '#lib/functions/final-exams.remote.js';
	import TermSelector from '#lib/components/TermSelector.svelte';
	import { getTermStore } from '#lib/utils/context.js';
	import { getRoomCanonicalPath } from '#lib/utils/entity/entity-urls.js';
	import { FINALS_SCOPE_NOTE, formatExamTime } from '#lib/utils/final-exams/final-exams.js';
	import { fullScreenReveal } from '#lib/utils/motion.js';
	import { finalsWindowLabel } from '#lib/utils/term/term-calendar.js';
	import type { FinalExamRow } from '#lib/utils/types.d.ts';
	import ScheduleMessage from '../today/ScheduleMessage.svelte';
	import '../today/schedule.css';

	let {
		filter = $bindable(''),
		returnToToday = false
	}: { filter?: string; returnToToday?: boolean } = $props();
	const termStore = getTermStore();
	const reducedMotion = new MediaQuery('(prefers-reduced-motion: reduce)');
	const dateFormat = new Intl.DateTimeFormat('en-PH', {
		weekday: 'long',
		month: 'long',
		day: 'numeric',
		timeZone: 'UTC'
	});

	let input: HTMLInputElement;
	let waitingForTerm = $state(true);
	let aboutOpen = $state(false);
	const term = $derived(termStore.activeTermId);
	const exams = $derived(term == null ? null : getFinalExams({ termId: term }));
	const rows = $derived(exams?.current);
	const loading = $derived(exams ? exams.loading : waitingForTerm);
	const finalsWindow = $derived(finalsWindowLabel(term));
	const noSchedule = $derived(rows?.length === 0 && !loading && !exams?.error);
	const groups = $derived.by(() => {
		const needle = filter.trim().toUpperCase();
		const result = new Map<string, FinalExamRow[]>();
		for (const row of rows ?? []) {
			if (
				needle &&
				![row.courseCode, row.courseTitle, row.section, row.roomCode].some((value) =>
					value?.toUpperCase().includes(needle)
				)
			)
				continue;
			const group = result.get(row.examDate);
			if (group) group.push(row);
			else result.set(row.examDate, [row]);
		}
		return result;
	});

	onMount(() => {
		void termStore.init().finally(() => {
			waitingForTerm = false;
		});
	});

	function clearSearch() {
		filter = '';
		input.focus();
	}

	function retry() {
		if (!exams) {
			// A failed term bootstrap is cached for the lifetime of the app.
			window.location.reload();
			return;
		}
		// Errors are exposed by the query and rendered in place.
		void exams.refresh().catch(() => {});
	}
</script>

{#snippet rowContent(exam: FinalExamRow)}
	<span class="schedule-time">
		{formatExamTime(exam.startsAt)}
		<span class="schedule-caption">{formatExamTime(exam.endsAt)}</span>
	</span>
	<span>
		{exam.courseCode}{exam.section ? ' ' + exam.section : ''}
		{#if exam.courseTitle}<span class="sr-only">, {exam.courseTitle}</span>{/if}
		<span class="schedule-caption">{exam.roomCode || 'Room TBA'}</span>
	</span>
	{#if exam.roomId && exam.roomCode}
		<ChevronRight size={20} class="text-(--schedule-muted)" aria-hidden="true" />
	{/if}
{/snippet}

<div
	class="student-schedule finals-screen pointer-events-auto overflow-y-auto"
	in:fly={fullScreenReveal(reducedMotion.current)}
>
	<div class="finals-layout">
		<header class="flex min-w-0 flex-col gap-2">
			<div class="flex items-center gap-1">
				<a
					class="back"
					href="/map/today"
					aria-label="Back to Today"
					onclick={(event) => {
						if (!returnToToday || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
							return;
						event.preventDefault();
						history.back();
					}}
				>
					<ArrowLeft size={24} aria-hidden="true" />
				</a>
				<h1 class="text-2xl font-bold">Final exams</h1>
			</div>
			<div class="term flex min-h-9 items-center justify-between gap-2 text-sm font-semibold">
				<span class="text-(--schedule-muted)">Semester</span>
				{#if termStore.terms.length}
					<TermSelector variant="chip" />
				{:else}
					<span>{waitingForTerm ? 'Loading…' : 'Unavailable'}</span>
				{/if}
			</div>

			<div>
				<label for="exam-filter" class="mb-1 block text-sm font-semibold text-(--schedule-muted)">
					Course, section or room
				</label>
				<div class="search">
					<Search size={20} aria-hidden="true" />
					<input
						id="exam-filter"
						type="search"
						placeholder="Search final exams"
						bind:this={input}
						bind:value={filter}
						class="min-w-0 flex-1"
					/>
					{#if filter}
						<button type="button" class="clear" aria-label="Clear search" onclick={clearSearch}>
							<X size={18} aria-hidden="true" />
						</button>
					{/if}
				</div>
			</div>
		</header>

		<div class="results flex min-w-0 flex-col gap-4" aria-live="polite" aria-busy={loading}>
			{#if loading}
				<p class="font-semibold" role="status">Loading final exams…</p>
				<div class="schedule-card -mt-1 flex flex-col gap-6 p-5" aria-hidden="true">
					{#each [1, 2, 3] as i (i)}
						<div class="placeholder"></div>
					{/each}
				</div>
			{:else if exams?.error || !rows}
				<ScheduleMessage
					illustration="offline"
					heading="Couldn’t load final exams"
					description={exams
						? 'Check your connection and try again. Your filters will stay in place.'
						: 'Check your connection and reload the schedule.'}
				>
					{#snippet action()}
						<button class="schedule-action schedule-primary" type="button" onclick={retry}>
							<RotateCcw size={18} aria-hidden="true" /> Try again
						</button>
					{/snippet}
				</ScheduleMessage>
			{:else if noSchedule}
				<ScheduleMessage
					illustration="no-classes"
					heading="No exams for this term"
					description={finalsWindow
						? 'No schedule published yet. The exam period is ' + finalsWindow + '.'
						: 'Check another semester or look up the exam period.'}
				>
					{#snippet action()}
						<a class="schedule-action schedule-primary" href="/map/calendar"
							>See academic calendar</a
						>
					{/snippet}
				</ScheduleMessage>
			{:else if !groups.size}
				<ScheduleMessage
					illustration="no-classes"
					heading="No matching exams"
					description={'No exams match “' +
						filter.trim() +
						'”. Try another course, section or room.'}
				>
					{#snippet action()}
						<button class="schedule-action schedule-primary" type="button" onclick={clearSearch}
							>Clear search</button
						>
					{/snippet}
				</ScheduleMessage>
			{:else}
				{#each groups as [date, dayExams] (date)}
					<section aria-labelledby={'exams-' + date}>
						<div class="mb-2 flex items-baseline justify-between gap-2">
							<h2 class="font-semibold" id={'exams-' + date}>
								{dateFormat.format(new Date(date))}
							</h2>
							<span class="schedule-caption"
								>{dayExams.length} {dayExams.length === 1 ? 'exam' : 'exams'}</span
							>
						</div>
						<ul class="schedule-card">
							{#each dayExams as exam (exam.id)}
								<li title={exam.courseTitle ?? undefined}>
									{#if exam.roomId && exam.roomCode}
										<a class="schedule-row" href={getRoomCanonicalPath({ id: exam.roomId })}>
											{@render rowContent(exam)}
										</a>
									{:else}
										<div class="schedule-row">{@render rowContent(exam)}</div>
									{/if}
								</li>
							{/each}
						</ul>
					</section>
				{/each}
			{/if}
		</div>

		<footer>
			<div class="flex flex-wrap items-center justify-between gap-1">
				<button
					class="about"
					type="button"
					aria-expanded={aboutOpen}
					aria-controls="exam-times"
					onclick={() => (aboutOpen = !aboutOpen)}
				>
					<Info size={18} aria-hidden="true" /> About these times
				</button>
				{#if !noSchedule}
					<a class="schedule-action" href="/map/calendar">Academic calendar</a>
				{/if}
			</div>
			<p class="schedule-caption mt-1" hidden={!aboutOpen} id="exam-times">{FINALS_SCOPE_NOTE}</p>
		</footer>
	</div>
</div>

<style>
	.finals-screen {
		background: var(--schedule-bg);
	}
	.finals-layout {
		max-width: 41.25rem;
		margin-inline: auto;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1rem;
		padding: 1rem 1.25rem;
	}
	.back,
	.clear {
		display: grid;
		place-items: center;
		width: 2.25rem;
		height: 2.25rem;
		border-radius: 50%;
		color: var(--schedule-muted);
	}
	.term :global(.term-filter-chip__button) {
		border: 0;
		padding: 0.5rem;
		background: transparent;
		box-shadow: none;
		color: inherit;
		min-height: 0;
		height: auto;
		font: inherit;
	}
	.term :global(.term-filter-chip__button svg:first-child) {
		display: none;
	}
	.term :global(.term-filter-chip__button span) {
		max-width: none;
		white-space: normal;
	}
	.search {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0 0.125rem 0 0.75rem;
		min-height: 2.5rem;
		color: var(--schedule-muted);
		border-radius: 1.5rem;
		border: 1px solid var(--theme-border-strong, #887571);
		background: var(--schedule-surface);
		box-shadow: 0 2px 6px #241c1929;
	}
	.search:focus-within {
		outline: 2px solid var(--schedule-brand);
		outline-offset: 2px;
	}
	input {
		outline: none;
		color: var(--theme-text, #1f1a19);
	}
	input::placeholder {
		color: var(--schedule-muted);
	}
	input::-webkit-search-cancel-button {
		display: none;
	}
	.placeholder {
		background: var(--schedule-soft);
		border-radius: 0.75rem;
		width: 2.5rem;
		height: 2.5rem;
	}
	.placeholder::before,
	.placeholder::after {
		content: '';
		display: block;
		background: inherit;
		border-radius: inherit;
		position: relative;
		top: 0.25rem;
		left: 3.25rem;
		height: 0.75rem;
		width: 10rem;
		margin-bottom: 0.5rem;
	}
	.placeholder::after {
		width: 7rem;
	}
	li + li {
		border-top: 1px solid var(--theme-border, #e8e4e3);
	}
	li:first-child {
		border-top-left-radius: inherit;
		border-top-right-radius: inherit;
	}
	li:last-child {
		border-bottom-left-radius: inherit;
		border-bottom-right-radius: inherit;
	}
	.finals-screen .schedule-row {
		padding-block: 0.75rem;
	}
	.finals-screen .schedule-row:focus-visible {
		outline-offset: -2px;
	}
	.about {
		display: inline-flex;
		gap: 0.5rem;
		align-items: center;
		font-size: 0.875rem;
		line-height: 1.25rem;
		font-weight: 600;
		padding: 0.5rem 0.25rem;
		color: var(--schedule-brand);
	}
	footer .schedule-action {
		padding-inline: 0.5rem;
	}
	@media (max-width: 63.999rem) and (min-height: 38rem) {
		header,
		footer {
			position: sticky;
			z-index: 1;
			background: var(--schedule-bg);
		}
		header {
			top: 0;
			box-shadow:
				0 -1rem var(--schedule-bg),
				0 0.5rem var(--schedule-bg);
		}
		footer {
			bottom: 0;
			box-shadow:
				0 -0.5rem var(--schedule-bg),
				0 1rem var(--schedule-bg);
		}
		.finals-screen {
			scroll-padding-block: 11rem 4rem;
		}
	}
	@media (min-width: 64rem) {
		.finals-layout {
			max-width: 73.375rem;
			grid-template-columns: minmax(20rem, 24.375rem) minmax(0, 1fr);
			grid-template-rows: auto 1fr;
			column-gap: 4rem;
			padding-top: 1.5rem;
		}
		.results {
			grid-column: 2;
			grid-row: 1 / 3;
		}
		header {
			position: sticky;
			top: 1.5rem;
		}
		footer {
			align-self: start;
			position: sticky;
			top: 11rem;
		}
	}
	@media (max-width: 22rem) {
		.finals-layout {
			padding-inline: 1rem;
		}
	}
</style>

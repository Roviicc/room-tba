<script lang="ts">
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Clock from '@lucide/svelte/icons/clock';
	import MapPin from '@lucide/svelte/icons/map-pin';
	import Plus from '@lucide/svelte/icons/plus';
	import { onMount, tick } from 'svelte';
	import { fly } from 'svelte/transition';
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { getClassesByCourseCode } from '#lib/functions/classes.remote.js';
	import { getRoomById } from '#lib/functions/rooms.remote.js';
	import { getPlannerStore, getSearchInfo, getTermStore } from '#lib/utils/context.js';
	import { getRoomCanonicalPath } from '#lib/utils/entity/entity-urls.js';
	import { fullScreenReveal } from '#lib/utils/motion.js';
	import {
		buildAgenda,
		type AgendaDay,
		type AgendaEntry
	} from '#lib/utils/planner/today-agenda.js';
	import {
		formatTermDateRange,
		isDateWithinTerm,
		toManilaDateKey
	} from '#lib/utils/term/term-calendar.js';
	import {
		agendaParts,
		classLabel,
		dayLabel,
		directionsTo,
		locationLabel,
		weekdayLabel
	} from './agenda.js';
	import ScheduleMessage from './ScheduleMessage.svelte';
	import TodayMap from './TodayMap.svelte';
	import WalkNote from './WalkNote.svelte';
	import './schedule.css';

	let {
		selectedDate = $bindable(null),
		routing = $bindable(false)
	}: {
		selectedDate?: string | null;
		routing?: boolean;
	} = $props();
	const plannerStore = getPlannerStore();
	const searchInfo = getSearchInfo();
	const termStore = getTermStore();
	const reducedMotion = new MediaQuery('(prefers-reduced-motion: reduce)');
	const wide = new MediaQuery('(min-width: 48rem)');
	let now = $state(new Date());
	let picker = $state<HTMLDivElement>();
	let waitingForTerm = $state(true);

	onMount(() => {
		void termStore.init().finally(() => {
			waitingForTerm = false;
		});
		const refresh = () => {
			now = new Date();
		};
		const timer = window.setInterval(refresh, 15000);
		document.addEventListener('visibilitychange', refresh);
		return () => {
			window.clearInterval(timer);
			document.removeEventListener('visibilitychange', refresh);
		};
	});

	const today = $derived(toManilaDateKey(now));
	const sections = $derived(plannerStore.activePlan?.sections ?? []);
	const hasPlan = $derived(sections.length > 0);
	const termRange = $derived(termStore.activeTerm && formatTermDateRange(termStore.activeTerm));
	const days = $derived.by(() => {
		const term = termStore.activeTerm;
		return buildAgenda(sections, { now: new Date(today) }).map((day) => {
			if (term && termRange && !isDateWithinTerm(term, new Date(day.dateKey)))
				return { ...day, entries: [], emptyLabel: `${term.label} runs ${termRange}.` };
			return day;
		});
	});
	const index = $derived(
		Math.max(
			0,
			days.findIndex((day) => day.dateKey === selectedDate)
		)
	);
	const day = $derived(days[index]);
	const offTerm = $derived(
		termStore.activeTerm &&
			termRange &&
			!isDateWithinTerm(termStore.activeTerm, new Date(day.dateKey))
	);
	const following = $derived(days[index + 1]);
	const nextDay = $derived(days.slice(index + 1).find((value) => value.entries.length));
	const { earlier, next, later, current, starts } = $derived(agendaParts(day, now));
	const previous = $derived(day.entries[day.entries.indexOf(next) - 1]);
	const done = $derived(!next && earlier.length > 0);

	// Plans persist natural keys. Resolve current room ids only for visible classes.
	const roomLookup = $derived.by(() => {
		const ids = new Map<string, number>();
		const termId = termStore.activeTermId;
		let loading = false;
		if (termId == null) return { ids, loading };
		const courses = new Set(
			[...day.entries, ...(nextDay?.entries ?? [])]
				.filter((entry) => entry.roomCode)
				.map((entry) => entry.courseCode)
		);
		for (const courseCode of courses) {
			const query = getClassesByCourseCode({ termId, courseCode });
			if (query.loading) loading = true;
			const rows = query.current;
			for (const row of rows ?? []) {
				if (row.roomCode && row.roomId) ids.set(row.roomCode, row.roomId);
			}
		}
		return { ids, loading };
	});
	const rooms = $derived(roomLookup.ids);
	const nextRoom = $derived(next?.roomCode ? rooms.get(next.roomCode) : undefined);
	const fromRoom = $derived(previous?.roomCode ? rooms.get(previous.roomCode) : undefined);
	const destination = $derived(nextRoom ? getRoomById(nextRoom).current : undefined);

	function openRoom(code: string) {
		const id = rooms.get(code);
		if (id) return goto(getRoomCanonicalPath({ id }));
		searchInfo.updateQuery({ type: 'result', category: 'room', value: code });
		return goto('/map');
	}

	async function routeAnotherDay() {
		const other =
			nextDay ?? days.find((candidate) => candidate !== day && candidate.entries.length);
		if (other) selectedDate = other.dateKey;
		routing = true;
		await tick();
		picker?.scrollIntoView({
			block: 'nearest',
			behavior: reducedMotion.current ? 'instant' : 'smooth'
		});
		picker?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({ preventScroll: true });
	}
</script>

{#snippet row(entry: AgendaEntry, finished: boolean)}
	{@const [start, end] = entry.timeLabel.split(' – ')}
	<span class="schedule-time">{start}<span class="schedule-caption">{end}</span></span>
	<span>
		{classLabel(entry)}
		{#if entry.courseTitle}<span class="sr-only">, {entry.courseTitle}</span>{/if}
		<span class="schedule-caption">{locationLabel(entry)}</span>
	</span>
	{#if finished}
		<CircleCheck size={18} class="text-ok" aria-label="Finished" />
	{:else if entry.roomCode}
		<ChevronRight size={20} class="text-(--schedule-muted)" aria-hidden="true" />
	{/if}
{/snippet}

{#snippet group(heading: string, groupDay: AgendaDay, entries: AgendaEntry[], finished = false)}
	<section aria-label={heading}>
		<h2 class="mb-2 font-semibold">{heading}</h2>
		<ul class="flex flex-col gap-2">
			{#each entries as entry (entry)}
				<li class="schedule-card" class:finished title={entry.courseTitle ?? undefined}>
					{#if entry.roomCode}
						{@const code = entry.roomCode}
						<button class="schedule-row" type="button" onclick={() => openRoom(code)}>
							{@render row(entry, finished)}
						</button>
					{:else}
						<div class="schedule-row">{@render row(entry, finished)}</div>
					{/if}
					<WalkNote previous={groupDay.entries[groupDay.entries.indexOf(entry) - 1]} {entry} />
				</li>
			{/each}
		</ul>
	</section>
{/snippet}

<div class="student-schedule today-screen" in:fly={fullScreenReveal(reducedMotion.current)}>
	<div class="agenda pointer-events-auto overflow-y-auto">
		<div class="mx-auto flex max-w-[37rem] flex-col gap-4">
			<header class="flex items-center justify-between gap-2">
				<div>
					<h1 class="text-[1.75rem]/9 font-bold">{day.title}</h1>
					<p class="schedule-caption">{weekdayLabel(day)}, {dayLabel(day)}</p>
				</div>
				{#if hasPlan && (next || nextDay) && !done && !routing}
					<button
						type="button"
						class="schedule-action shrink-0"
						onclick={() => (next ? (routing = true) : routeAnotherDay())}
					>
						{next ? 'Route my day' : 'Route another day'}
					</button>
				{/if}
			</header>

			{#if termStore.activeTermId == null && waitingForTerm}
				<section class="schedule-card flex flex-col gap-4 p-5" role="status">
					<p class="font-semibold">Loading your schedule…</p>
					<div class="h-5 w-2/3 rounded-lg bg-(--schedule-soft)" aria-hidden="true"></div>
					<div class="h-5 w-1/2 rounded-lg bg-(--schedule-soft)" aria-hidden="true"></div>
				</section>
			{:else if termStore.activeTermId == null && !termStore.loaded}
				<ScheduleMessage
					illustration="offline"
					heading="Couldn’t load your schedule"
					description="Check your connection and try again."
				>
					{#snippet action()}
						<button
							type="button"
							class="schedule-action schedule-primary"
							onclick={() => window.location.reload()}>Try again</button
						>
					{/snippet}
				</ScheduleMessage>
			{:else if !hasPlan}
				{#if offTerm}<p role="note" class="schedule-caption">{day.emptyLabel}</p>{/if}
				<ScheduleMessage
					illustration="no-classes"
					heading="Nothing planned yet"
					description="Add a class to your plan to see your daily schedule here."
				>
					{#snippet action()}
						<a class="schedule-action schedule-primary" href="/map/planner">
							<Plus size={18} aria-hidden="true" /> Add a class
						</a>
					{/snippet}
				</ScheduleMessage>
			{:else}
				<div class="week" role="group" aria-label="Choose a day" bind:this={picker}>
					{#each days as candidate (candidate.dateKey)}
						<button
							type="button"
							aria-label="{weekdayLabel(candidate)}, {dayLabel(candidate)}"
							aria-pressed={day === candidate}
							aria-current={candidate.isToday ? 'date' : undefined}
							onclick={() => (selectedDate = candidate.isToday ? null : candidate.dateKey)}
						>
							<span class="block text-xs">{weekdayLabel(candidate).slice(0, 3)}</span>
							<span class="font-semibold">{Number(candidate.dateKey.slice(-2))}</span>
						</button>
					{/each}
				</div>
				{#if routing}
					<section class="schedule-card p-4">
						<div class="flex items-center justify-between">
							<h2 class="text-xl font-semibold">Class route</h2>
							<button type="button" class="schedule-action" onclick={() => (routing = false)}
								>Done</button
							>
						</div>
						{#if day.entries.length}<p class="schedule-caption mt-1">
								Choose a stop for walking directions.
							</p>{/if}
						<ol>
							{#each day.entries as entry, i (entry)}
								{@const href = directionsTo(entry, day.entries[i - 1], rooms)}
								<li class="mt-3 flex items-center justify-between gap-2">
									<div>
										<p class="font-semibold">{i + 1}. {classLabel(entry)}</p>
										{#if entry.courseTitle}<p class="schedule-caption">{entry.courseTitle}</p>{/if}
										<p class="schedule-caption">{entry.timeLabel} · {locationLabel(entry)}</p>
									</div>
									{#if href}
										<a
											class="schedule-action shrink-0"
											{href}
											aria-label="Directions to {entry.roomCode}"
											><span class="schedule-direction"></span>Go</a
										>
									{:else}
										<span class="schedule-caption"
											>{entry.roomCode && roomLookup.loading
												? 'Finding room…'
												: 'No route available'}</span
										>
									{/if}
								</li>
							{:else}
								<li class="pt-3">{day.emptyLabel}</li>
							{/each}
						</ol>
					</section>
				{:else if next}
					{@const directions = directionsTo(next, previous, rooms)}
					<section class="schedule-card spotlight flex flex-col gap-3 p-4" aria-label="Next class">
						<div>
							<p class="text-sm font-semibold text-(--schedule-brand)">
								{current ? 'Current class' : day.isToday ? 'Next class' : 'First class'} &nbsp; · &nbsp;
								{starts}
							</p>
							<h2 class="text-2xl font-bold">{classLabel(next)}</h2>
							{#if next.courseTitle}<p class="text-(--schedule-muted)">{next.courseTitle}</p>{/if}
						</div>
						<div class="flex flex-col gap-1">
							<p class="flex items-center gap-2">
								<Clock
									size={20}
									class="text-(--schedule-muted)"
									aria-hidden="true"
								/>{next.timeLabel}
							</p>
							{#if next.roomCode}
								{@const code = next.roomCode}
								<button
									type="button"
									class="flex items-center gap-2 text-left hover:underline"
									onclick={() => openRoom(code)}
								>
									<MapPin size={20} class="shrink-0 text-(--schedule-muted)" aria-hidden="true" />
									{code}{destination?.buildingName ? ', ' + destination.buildingName : ''}
								</button>
							{:else}
								<p class="text-(--schedule-muted)">{locationLabel(next)}</p>
							{/if}
						</div>
						{#if !current}<WalkNote {previous} entry={next} prominent />{/if}
						{#if directions && destination?.lat != null && destination.lon != null}
							<a class="schedule-action schedule-primary" href={directions}>
								<span class="schedule-direction"></span>Directions
							</a>
						{/if}
					</section>
				{:else if done}
					<section class="schedule-card flex items-center gap-3 p-4">
						<span class="done grid size-12 place-items-center rounded-2xl text-ok">
							<CircleCheck size={24} aria-hidden="true" />
						</span>
						<div>
							<h2 class="text-xl font-semibold">Done for today</h2>
							<p class="schedule-caption">
								{earlier.length} of {earlier.length}
								{earlier.length === 1 ? 'class' : 'classes'} finished
							</p>
						</div>
					</section>
				{:else}
					<ScheduleMessage
						illustration="free-day"
						heading={day.isToday ? 'No classes today' : 'No classes this day'}
						description={offTerm
							? day.emptyLabel
							: nextDay
								? 'Your next class is ' +
									(nextDay.title === 'Tomorrow' ? 'tomorrow' : 'on ' + nextDay.title) +
									' at ' +
									nextDay.entries[0].timeLabel.split(' – ')[0] +
									'.'
								: 'Check your plan for the rest of your schedule.'}
					>
						{#snippet action()}
							<a class="schedule-action w-full" href="/map/planner">
								<CalendarDays size={18} aria-hidden="true" /> View my plan
							</a>
						{/snippet}
					</ScheduleMessage>
				{/if}
			{/if}

			<div class="grid grid-cols-2 gap-2">
				<a class="schedule-action" href="/map/final-exams">Final exams</a>
				<a class="schedule-action" href="/map/calendar">Academic calendar</a>
			</div>
			{#if hasPlan && !routing}
				{#if later.length}
					{@render group(day.isToday ? 'Later today' : 'Later that day', day, later)}
				{/if}
				{#if earlier.length}
					{@render group('Earlier today', day, earlier, true)}
				{/if}
				{#if following && !following.entries.length && nextDay}
					<section>
						<h2 class="mb-2 font-semibold">{following.title}, {dayLabel(following)}</h2>
						<p class="schedule-card p-4 text-(--schedule-muted)">{following.emptyLabel}</p>
					</section>
				{/if}
				{#if nextDay}
					{@render group(nextDay.title + ', ' + dayLabel(nextDay), nextDay, nextDay.entries)}
				{/if}
				{#if day.entries.length && days.some((other) => other !== day && other.entries.length)}
					<button class="schedule-action" type="button" onclick={routeAnotherDay}
						>Route another day</button
					>
				{/if}
			{/if}
		</div>
	</div>
	{#if wide.current}
		<TodayMap {destination} {fromRoom} />
	{/if}
</div>

<style>
	.today-screen {
		pointer-events: none;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		overflow: hidden;
	}
	.agenda {
		background: var(--schedule-bg);
		padding: 1rem 1.25rem;
	}
	.week {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 0.25rem;
		margin-top: -0.5rem;
	}
	.week button {
		border-radius: 0.75rem;
		padding-block: 0.25rem;
	}
	.week button:hover {
		background: var(--schedule-soft);
	}
	.week button[aria-pressed='true'] {
		background: var(--schedule-fill);
		color: white;
	}
	.agenda .spotlight {
		border-radius: 1.5rem;
	}
	.done {
		background: var(--theme-green-soft, #effaf3);
	}
	.finished {
		color: var(--schedule-muted);
	}
	@media (max-width: 22rem) {
		.agenda {
			padding-inline: 1rem;
		}
	}
	@media (min-width: 48rem) {
		.today-screen {
			--gutter: clamp(1.5rem, 3.33vw, 3rem);
			--gap: clamp(1.5rem, 2.22vw, 2rem);
			grid-template-columns: minmax(0, 45.1fr) minmax(0, 54.9fr);
			padding: 0 var(--gutter);
			gap: var(--gap);
		}
		.agenda {
			position: relative;
			margin-inline: calc(-1 * var(--gutter)) calc(-0.5 * var(--gap));
			padding: 1rem calc(0.5 * var(--gap)) 1rem var(--gutter);
			z-index: 1;
			scrollbar-width: thin;
		}
	}
	@media (48rem <= width < 64rem) {
		.today-screen {
			--gutter: 1.5rem;
			grid-template-columns: minmax(0, 49.1fr) minmax(0, 50.9fr);
		}
	}
</style>

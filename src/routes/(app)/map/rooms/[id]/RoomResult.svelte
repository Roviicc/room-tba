<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import PlaceFooter from '#lib/components/place/PlaceFooter.svelte';
	import PlaceHeader from '#lib/components/place/PlaceHeader.svelte';
	import FinalExamsList from '#lib/components/room/FinalExamsList.svelte';
	import RoomSchedule from '#lib/components/room/RoomSchedule.svelte';
	import TermSelector from '#lib/components/TermSelector.svelte';
	import { suggester } from '#lib/utils/suggest.js';
	import Button from '#lib/components/ui/Button.svelte';
	import Notice from '#lib/components/ui/Notice.svelte';
	import { roomCategoryLabel } from '#lib/constants/content/categories/room.js';
	import { getClassesByRoomId } from '#lib/functions/classes.remote.js';
	import { getFinalExams } from '#lib/functions/final-exams.remote.js';
	import type { getRoomById } from '#lib/functions/rooms.remote.js';
	import { Clock } from '#lib/utils/clock.svelte.js';
	import { getModalStore, getTermStore } from '#lib/utils/context.js';
	import { expandCampusAbbreviations } from '#lib/utils/place-facts.js';
	import { roomStatus } from '#lib/utils/room-day.js';
	import { isDateWithinTerm } from '#lib/utils/term/term-calendar.js';

	const { room }: { room: Awaited<ReturnType<typeof getRoomById>> } = $props();

	const termStore = getTermStore();
	const modalStore = getModalStore();
	const suggest = suggester();
	const helpOthers = () =>
		suggest({
			kind: 'directions',
			entityType: 'room',
			id: room.id,
			version: room.version,
			name: room.code,
			detail: [room.code, room.buildingName].filter(Boolean).join(', ')
		});
	const clock = new Clock();

	const inSession = $derived(
		termStore.activeTerm ? isDateWithinTerm(termStore.activeTerm, clock.now) : false
	);
	/** The room's own note first, then how to reach the building. */
	const findingNotes = $derived(
		[room.description, room.directions, room.buildingDirections]
			.filter((note): note is string => Boolean(note?.trim()))
			.map(expandCampusAbbreviations)
	);
	const edit = $derived({
		id: room.id,
		version: room.version,
		description: room.description ?? '',
		directions: room.directions ?? ''
	});
</script>

<PlaceHeader
	title={room.code}
	label={roomCategoryLabel(room.category)}
	facts={room.fullName}
	parent={room.buildingId && room.buildingName
		? { label: room.buildingName, href: `/map/buildings/${room.buildingId}` }
		: null}
	at={room}
	to={`room:${room.id}`}
	pinName={room.buildingName ?? undefined}
/>

{#snippet finding()}
	{#if room.imageUrl}
		<img
			class="photo"
			src={room.imageUrl}
			alt={room.code}
			width="800"
			height="450"
			loading="lazy"
			decoding="async"
		/>
	{/if}
	<section class="info" aria-labelledby="room-how-to-find" data-sheet-peek-end>
		<h3 id="room-how-to-find">How to find it</h3>
		{#each findingNotes as note (note)}
			<p>{note}</p>
		{:else}
			<p>No directions yet.</p>
		{/each}
		{#if !room.directions}
			<Button kind="secondary" onclick={helpOthers}>
				{#snippet icon()}<DesignIcon name="stairs" />{/snippet}
				Help others find it
			</Button>
		{/if}
	</section>
{/snippet}

<svelte:boundary>
	{#snippet pending()}{@render finding()}{/snippet}
	{#snippet failed()}
		{@render finding()}
		<Notice icon="clock" detail="This room’s classes aren’t loading right now." />
	{/snippet}
	{@const classes =
		termStore.activeTermId === null
			? []
			: await getClassesByRoomId({ termId: termStore.activeTermId, roomId: room.id })}
	{#if classes.length > 0 && inSession}
		{@const status = roomStatus(classes, clock.now)}
		<Notice icon="clock" title={status.title} detail={status.detail} />
	{/if}
	{@render finding()}
	<section class="info classes" aria-labelledby="room-classes">
		<div class="heading">
			<h3 id="room-classes">Classes in this room</h3>
			{#if classes.length > 0}
				<button
					type="button"
					class="link"
					onclick={() => modalStore.openModal('schedule-expand', { classes, code: room.code })}
				>
					See the week
				</button>
			{/if}
		</div>
		{#if classes.length > 0}
			<RoomSchedule {classes} now={clock.now} {inSession} />
		{:else}
			<p>
				No classes listed for this room{termStore.activeTerm
					? ` in ${termStore.activeTerm.label}`
					: ''}.
			</p>
		{/if}
		<TermSelector />
		<p>From class schedules only. A room may still be used for other things.</p>
	</section>
</svelte:boundary>
{#if termStore.activeTermId !== null}
	<svelte:boundary>
		{#snippet pending()}{/snippet}
		{#snippet failed()}{/snippet}
		{@const exams = await getFinalExams({ termId: termStore.activeTermId, roomCode: room.code })}
		{#if exams.length > 0}
			<section class="info" aria-labelledby="room-finals">
				<h3 id="room-finals">Final exams in this room, {exams.length}</h3>
				<FinalExamsList {exams} />
			</section>
		{/if}
	</svelte:boundary>
{/if}
<PlaceFooter
	type="room"
	name={room.code}
	{edit}
	updatedAt={room.updatedAt}
	at={{ lat: room.lat, lon: room.lon }}
/>

<style>
	.info {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.classes {
		gap: 0.75rem;
	}

	.heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}

	h3 {
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.3;
	}

	.info > p {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	.link {
		margin-block: -0.75rem;
		padding-block: 0.75rem;
		color: var(--theme-accent-text);
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
		cursor: pointer;
	}

	.link:hover {
		text-decoration: underline;
	}

	.link:focus-visible {
		outline: 3px solid var(--theme-focus);
	}

	.photo {
		width: 100%;
		height: 10rem;
		border-radius: var(--radius-xl);
		object-fit: cover;
	}
</style>

<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import { getRoomIdByCode } from '#lib/functions/rooms.remote.js';
	import type { TripEnd } from '#lib/stores/new/map/DirectionsStore.svelte.js';
	import {
		getDirectionsStore,
		getPlannerStore,
		getSavedPlacesStore,
		getTermStore,
		getUserLocation
	} from '#lib/utils/context.js';
	import {
		buildAgenda,
		findNextClass,
		formatClock,
		manilaMinutes
	} from '#lib/utils/planner/today-agenda.js';
	import { isDateWithinTerm } from '#lib/utils/term/term-calendar.js';
	import { pointOfPage } from '#lib/utils/entity/page-point.js';
	import { type Choice, type Trip, YOUR_LOCATION } from './trip.svelte.js';

	/** One-tap answers for a trip's empty end: class, saved and recent places. */
	let { trip, end }: { trip: Trip; end: TripEnd } = $props();

	/** Enough to cover the usual trip without becoming a list to read. */
	const MAX_PLACES = 2;

	const directions = getDirectionsStore();
	const userLocation = getUserLocation();
	const savedPlaces = getSavedPlacesStore();
	const plannerStore = getPlannerStore();
	const termStore = getTermStore();

	const now = new Date();
	const classRoom = $derived.by(() => {
		const sections = plannerStore.activePlan?.sections ?? [];
		const term = termStore.activeTerm;
		if (term && !isDateWithinTerm(term, now)) return null;
		if (end !== 'from') {
			const next = findNextClass(sections, term, now);
			return next?.roomCode
				? {
						code: next.roomCode,
						detail: `Next class, ${next.courseCode} at ${formatClock(next.startMin)}`
					}
				: null;
		}
		const last = buildAgenda(sections, { now, days: 1 })[0]?.entries.findLast(
			(entry) => entry.endMin <= manilaMinutes(now)
		);
		return last?.roomCode ? { code: last.roomCode, detail: 'Your previous class' } : null;
	});

	const places = $derived.by(() => {
		const saved = savedPlaces.saved.map((place) => ({
			...place,
			detail: 'Saved place',
			icon: 'star'
		}));
		const recent = savedPlaces.recent.map((place) => ({
			...place,
			detail: 'Recent',
			icon: 'clock'
		}));
		const used = new Set([classRoom?.code, trip.startName, trip.destinationName]);
		const out: { title: string; detail: string; icon: string; point: string }[] = [];
		for (const { href, label, detail, icon } of end === 'from'
			? [...saved, ...recent]
			: [...recent, ...saved]) {
			const point = pointOfPage(href);
			if (!point || used.has(label)) continue;
			used.add(label);
			out.push({ title: label, detail, icon, point });
			if (out.length === MAX_PLACES) break;
		}
		return out;
	});

	function take(choice: Choice | null) {
		directions.stopPicking();
		void trip.set(end, choice);
	}

	async function takeRoom(code: string) {
		const id = await getRoomIdByCode(code);
		if (id) take({ point: `room:${id}`, name: code });
	}

	function takeMyLocation() {
		if (!userLocation.coords) userLocation.requestLocation();
		take(null);
	}
</script>

{#snippet choice(title: string, detail: string, iconName: string, pick: () => void)}
	<Row {title} {detail}>
		{#snippet icon()}<DesignIcon name={iconName} size={22} />{/snippet}
		{#snippet trailing()}
			<Button
				kind="soft"
				size="small"
				aria-label={end === 'from' ? `Start from ${title}` : `Go to ${title}`}
				onclick={pick}
			>
				{end === 'from' ? 'Use' : 'Go'}
			</Button>
		{/snippet}
	</Row>
{/snippet}

<ul aria-label={end === 'from' ? 'Start from' : 'Go to'}>
	{#if end === 'from' && !userLocation.failure}
		{@render choice(
			YOUR_LOCATION,
			userLocation.coords ? 'Where you are now' : 'Needs location access',
			'locate',
			takeMyLocation
		)}
	{/if}
	{#if classRoom}
		{@const { code, detail } = classRoom}
		{@render choice(code, detail, 'class', () => void takeRoom(code))}
	{/if}
	{#each places as place (place.point)}
		{@render choice(place.title, place.detail, place.icon, () =>
			take({ point: place.point, name: place.title })
		)}
	{/each}
</ul>

<script lang="ts">
	import LoadingIndicator from '#lib/components/LoadingIndicator.svelte';
	import { getClassSuggestions, getUnionSuggestions } from '#lib/functions/search.remote.js';
	import { getSavedPlacesStore, getTermStore } from '#lib/utils/context.js';
	import { searchTrail } from '#lib/utils/makiling-trail.js';
	import {
		classSuggestions,
		closeMatchQuery,
		groupSuggestions,
		normalizeCourseQuery,
		type SearchRow
	} from '#lib/utils/search-suggestions.js';
	import { courseHref } from '#lib/utils/class-offering-groups.js';
	import { pointOfPage } from '#lib/utils/entity/page-point.js';
	import type { EntityType } from '#lib/utils/types.js';
	import Suggestion from './Suggestion.svelte';

	type Props = {
		/** What the field says now. */
		query: string;
		/** What to look up: the same, after a pause in typing. */
		text: string;
		onpick?: () => void;
		/** Fills a field: only places to go to or from are offered. */
		onchoose?: (row: { href: string; value: string }) => void;
	};
	let { query, text, onpick, onchoose }: Props = $props();

	const termStore = getTermStore();
	const savedPlaces = getSavedPlacesStore();
	const SAVED_PREVIEW = 5;

	const entityPath = (type: EntityType, id: number) => `/map/${type}s/${id}`;
	/** "/map/dorms/4" is a dorm. */
	const kindOf = (href: string) =>
		(/^\/map\/(\w+)s\//.exec(href)?.[1] ?? 'place') as SearchRow['category'];

	async function entities(text: string): Promise<SearchRow[]> {
		const rows = await getUnionSuggestions(text);
		return rows.map(({ id, name, type }) => ({
			category: type,
			value: name,
			href: entityPath(type, id)
		}));
	}

	async function classes(text: string): Promise<SearchRow[]> {
		const course = normalizeCourseQuery(text);
		const termId = termStore.activeTermId;
		if (!course || termId === null) return [];
		return classSuggestions(course, await getClassSuggestions({ termId, course })).map(
			({ value, secondary, roomId, courseCode, section }) => ({
				category: 'class',
				value,
				secondary,
				// A trip goes to its room; otherwise the class has a page of its own.
				href: onchoose
					? roomId
						? `/map/rooms/${roomId}`
						: undefined
					: courseHref(courseCode ?? '', section ?? undefined)
			})
		);
	}

	const waiting = $derived(query !== text);
	const offered = (rows: SearchRow[]) =>
		onchoose ? rows.filter(({ href }) => href && pointOfPage(href)) : rows;
	const saved = $derived(savedPlaces.saved.filter(({ href }) => !onchoose || pointOfPage(href)));
	const recent = $derived(savedPlaces.recent.filter(({ href }) => !onchoose || pointOfPage(href)));

	async function search(text: string) {
		const trail: SearchRow[] = searchTrail(text)
			.slice(0, 3)
			.map((hit) => ({
				category: 'trail',
				value: hit.label,
				secondary: hit.secondary,
				href: `/map/trail?trail=${hit.target}`
			}));
		const [places, sections] = await Promise.all([entities(text), classes(text)]);
		const found = offered([...places, ...sections, ...trail]);
		const stem = found.length === 0 ? closeMatchQuery(text) : null;
		return { found, close: stem ? offered(await entities(stem)) : [] };
	}
</script>

{#snippet looking()}
	<p class="status"><LoadingIndicator label="Searching…" /></p>
{/snippet}

{#if query === ''}
	{#if saved.length > 0}
		<h2>Saved</h2>
		{#each saved.slice(0, SAVED_PREVIEW) as place (place.href)}
			<Suggestion
				category={kindOf(place.href)}
				value={place.label}
				href={place.href}
				{onpick}
				{onchoose}
			/>
		{/each}
	{/if}
	{#if recent.length > 0}
		<div class="head">
			<h2>Recent</h2>
			<button type="button" onclick={() => savedPlaces.clearRecent()}>Clear</button>
		</div>
		{#each recent as place (place.href)}
			<Suggestion
				category={kindOf(place.href)}
				value={place.label}
				href={place.href}
				{onpick}
				{onchoose}
			/>
		{/each}
	{:else if saved.length === 0}
		<p class="status">
			Search a room code like ICS MH1, a building, dorm, office, student org, or event.
		</p>
	{/if}
{:else if waiting}
	{@render looking()}
{:else}
	<svelte:boundary>
		{#snippet pending()}{@render looking()}{/snippet}
		{#snippet failed()}
			<p class="status" role="status">Search isn’t working right now. Try again in a moment.</p>
		{/snippet}
		{@const { found, close } = await search(text)}
		{#if found.length > 0}
			{#each groupSuggestions(found, text) as group (group.label)}
				{#if group.label}<h2 class="group">{group.label}</h2>{/if}
				{#each group.items as row, i (i)}
					<Suggestion {...row} query={text} {onpick} {onchoose} />
				{/each}
			{/each}
		{:else}
			<div role="status">
				<p class="title">No results for “{text}”</p>
				<p class="status">
					{close.length > 0
						? 'You might be looking for these close matches.'
						: 'Check the spelling, or try a room code like PS 105.'}
				</p>
			</div>
			{#each close as row (row.href)}
				<Suggestion {...row} {onpick} {onchoose} />
			{/each}
		{/if}
	</svelte:boundary>
{/if}

<style>
	h2 {
		padding: 0.5rem 0.25rem;
		font-size: 1rem;
		font-weight: 600;
	}

	.group:not(:first-child) {
		margin-top: 1.25rem;
	}

	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.head button {
		min-height: 2.75rem;
		padding-inline: 0.5rem;
		border-radius: 0.5rem;
		color: var(--theme-accent-text);
		font-size: 0.875rem;
		font-weight: 600;
		cursor: pointer;
	}

	.head button:hover {
		background: var(--theme-soft);
	}

	.head button:focus-visible {
		outline: 3px solid var(--theme-focus);
	}

	.title {
		padding: 0.5rem 0.25rem 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.status {
		padding: 0.25rem;
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}
</style>

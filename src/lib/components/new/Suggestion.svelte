<script lang="ts">
	import GraduationCap from '@lucide/svelte/icons/graduation-cap';
	import Route from '@lucide/svelte/icons/route';
	import School from '@lucide/svelte/icons/school';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import { matchHighlightRange, type SearchRow } from '#lib/utils/search-suggestions.js';

	type Props = SearchRow & {
		query?: string;
		onpick?: () => void;
		/** Fills a field instead of opening the page. */
		onchoose?: (row: { href: string; value: string }) => void;
	};
	let { value, category, secondary, href, query = '', onpick, onchoose }: Props = $props();

	const ICONS: Partial<Record<SearchRow['category'], string>> = {
		building: 'building',
		room: 'class',
		class: 'planner',
		dorm: 'dorm',
		event: 'event',
		organization: 'organization'
	};
	/** Bold only the typed characters where they start a word. */
	const range = $derived(matchHighlightRange(value, query));
</script>

{#snippet content()}
	<span class="icon">
		{#if category === 'division'}
			<School size={20} aria-hidden="true" />
		{:else if category === 'college'}
			<GraduationCap size={20} aria-hidden="true" />
		{:else if category === 'trail'}
			<Route size={20} aria-hidden="true" />
		{:else}
			<DesignIcon name={ICONS[category] ?? 'pin'} />
		{/if}
	</span>
	<span class="text">
		{#if range}{value.slice(0, range[0])}<strong>{value.slice(...range)}</strong>{value.slice(
				range[1]
			)}{:else}{value}{/if}
		{#if secondary}<small>{secondary}</small>{/if}
	</span>
{/snippet}

{#if href && onchoose}
	<button type="button" class="suggestion" onclick={() => onchoose({ href, value })}>
		{@render content()}
	</button>
{:else if href}
	<a class="suggestion" {href} onclick={onpick}>{@render content()}</a>
{:else}
	<!-- A class with no room yet has nowhere to go. -->
	<div class="row">{@render content()}</div>
{/if}

<style>
	.suggestion,
	.row {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 3rem;
		padding: 0.5rem 0.25rem;
		border-radius: 0.5rem;
	}

	button {
		width: 100%;
		text-align: left;
		cursor: pointer;
	}

	.suggestion:hover {
		background: var(--theme-soft);
	}

	.suggestion:focus-visible {
		outline: 3px solid var(--theme-focus);
	}

	.icon {
		display: inline-flex;
		flex: none;
		color: var(--theme-accent-text);
	}

	.text {
		min-width: 0;
		line-height: 1.4;
		overflow-wrap: anywhere;
	}

	strong {
		font-weight: 700;
	}

	small {
		display: block;
		color: var(--theme-text-muted);
		font-size: 0.875rem;
	}
</style>

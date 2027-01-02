<script lang="ts" module>
	/** One row of a directory. */
	export type ListItem = {
		href: string;
		name: string;
		detail: string | null;
		icon: string;
		image?: string | null;
		lat?: number | null;
		lon?: number | null;
	};
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import EntityEmptyState from '#lib/components/entity/EntityEmptyState.svelte';
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';
	import SegmentedTabs from '#lib/components/ui/SegmentedTabs.svelte';
	import { getUserLocation } from '#lib/utils/context.js';

	/** A whole directory: every entry, nearest first or A to Z. */
	type Props = {
		title: string;
		detail: string;
		items: ListItem[];
		/** Only where the list can tell how far things are. */
		sort?: 'nearest' | 'name' | null;
		onsort?: (sort: 'nearest' | 'name') => void;
		onback?: string | (() => void);
		/** Ways to narrow it down. */
		filters?: Snippet;
	};

	let {
		title,
		detail,
		items,
		sort = null,
		onsort,
		onback = '/map/explore',
		filters
	}: Props = $props();

	const userLocation = getUserLocation();

	function choose(id: string) {
		if (id === 'nearest' && !userLocation.coords) userLocation.requestLocation();
		onsort?.(id as 'nearest' | 'name');
	}
</script>

<div class="top">
	<PanelHeader {title} detail={items.length > 0 ? detail : undefined} {onback} onclose="/map" />
	{#if sort}
		<SegmentedTabs
			label="Sort by"
			tabs={[
				{ id: 'nearest', label: 'Nearest' },
				{ id: 'name', label: 'A to Z' }
			]}
			active={sort}
			onselect={choose}
		/>
	{/if}
	{@render filters?.()}
</div>
{#if items.length > 0}
	<ul aria-label={title}>
		{#each items as item (item.href)}
			<li class="place">
				<a href={item.href}>
					<span class="thumb">
						{#if item.image}
							<img
								src={item.image}
								alt=""
								loading="lazy"
								decoding="async"
								onerror={(event) => event.currentTarget.remove()}
							/>
						{:else}
							<DesignIcon name={item.icon} size={24} />
						{/if}
					</span>
					<span class="text">
						<span class="name">{item.name}</span>
						{#if item.detail}<span class="meta">{item.detail}</span>{/if}
					</span>
				</a>
			</li>
		{/each}
	</ul>
{:else}
	<EntityEmptyState
		title="This corner is still being mapped"
		description="Nothing is listed here yet. Check another list while we fill this one in."
	>
		{#snippet icon()}
			<svg viewBox="0 0 180 128" fill="none" aria-hidden="true">
				<rect x="28" y="34" width="124" height="70" rx="10" fill="currentColor" opacity=".1" />
				<rect
					x="28"
					y="34"
					width="124"
					height="70"
					rx="10"
					stroke="currentColor"
					stroke-width="3"
				/>
				<path d="M69 36v66M111 36v66" stroke="currentColor" stroke-width="2" opacity=".25" />
				<path
					d="M42 90c12-8 20-24 34-20s22 18 44-2"
					stroke="currentColor"
					stroke-width="3.5"
					stroke-linecap="round"
					stroke-dasharray="1 8"
				/>
				<circle cx="42" cy="90" r="4" fill="currentColor" />
				<path
					d="M124 22c-8.8 0-16 7-16 15.6 0 10.8 16 26.4 16 26.4s16-15.6 16-26.4C140 29 132.8 22 124 22Z"
					fill="currentColor"
					opacity=".85"
				/>
				<circle cx="124" cy="38" r="5.5" fill="white" />
			</svg>
		{/snippet}
	</EntityEmptyState>
{/if}

<style>
	/* Title and sort stay put while the list scrolls under them. */
	.top {
		position: sticky;
		top: 0;
		z-index: 1;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		margin-inline: calc(-1 * var(--sheet-pad, 1rem));
		padding-inline: var(--sheet-pad, 1rem);
		background: var(--theme-surface);
	}

	.place:not(:last-child) {
		border-bottom: 1px solid var(--theme-line);
	}

	.place a {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		width: 100%;
		padding-block: 0.5rem;
		text-align: left;
		cursor: pointer;
	}

	.place a:hover .name {
		color: var(--theme-accent-text);
	}

	.place a:focus-visible {
		outline: 3px solid var(--theme-focus);
		outline-offset: -3px;
	}

	.thumb {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		width: 3.25rem;
		height: 3.25rem;
		border-radius: 0.5rem;
		background: var(--theme-soft);
		color: var(--theme-text-muted);
		overflow: hidden;
	}

	.thumb img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.text {
		display: flex;
		flex-direction: column;
		gap: 0.0625rem;
		min-width: 0;
	}

	.name {
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.3;
		overflow-wrap: anywhere;
	}

	.meta {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	@media (min-width: 64rem) {
		.top {
			gap: 0.875rem;
		}

		.thumb {
			width: 3.5rem;
			height: 3.5rem;
		}
	}
</style>

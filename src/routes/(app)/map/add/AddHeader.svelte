<script lang="ts">
	import { page } from '$app/state';
	import Notice from '#lib/components/ui/Notice.svelte';
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';
	import { getAdminAuthStore, getMapStore } from '#lib/utils/context.js';
	import { ADD_LABELS, ADD_TITLES, ADD_TYPES, type AddType } from './types.js';

	/** What is being added, and where the map comes in. */
	let { type, pin = true }: { type: AddType; pin?: boolean } = $props();

	const map = getMapStore();
	const adminAuthStore = getAdminAuthStore();
	/** A spot chosen on the map stays when the kind changes. */
	const at = $derived(page.url.searchParams.get('at'));
	const href = (next: AddType) => `/map/add?type=${next}${at ? `&at=${at}` : ''}`;
</script>

<PanelHeader
	title={ADD_TITLES[type]}
	detail={adminAuthStore.canPublish ? 'It goes on the map right away' : 'An editor checks it first'}
	onclose="/map"
/>
<nav aria-label="What to add" data-sveltekit-replacestate>
	{#each ADD_TYPES as option (option)}
		<a
			href={href(option)}
			aria-current={option === type ? 'page' : undefined}
			{@attach (link) => {
				// The row scrolls sideways; the one that is on stays in sight.
				if (option === type && link.parentElement) {
					link.parentElement.scrollLeft = link.offsetLeft - link.parentElement.offsetWidth / 2;
				}
			}}
		>
			{ADD_LABELS[option]}
		</a>
	{/each}
</nav>
{#if pin}
	<Notice
		icon={map.draftPin ? 'check' : 'pin'}
		title={map.draftPin ? 'Pin placed' : 'Tap the map where it is'}
		detail={map.draftPin ? 'Tap somewhere else to move it.' : undefined}
	/>
{/if}

<style>
	nav {
		display: flex;
		gap: 0.375rem;
		margin-inline: calc(var(--sheet-pad, 1rem) * -1);
		padding-inline: var(--sheet-pad, 1rem);
		overflow-x: auto;
		scrollbar-width: none;
	}

	a {
		flex: none;
		padding: 0.6875rem 0.875rem;
		border: 1px solid var(--theme-line);
		border-radius: var(--radius-full);
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
	}

	a[aria-current] {
		border-color: var(--theme-accent-fill);
		background: var(--theme-accent-fill);
		color: #fff;
	}

	a:focus-visible {
		outline: 3px solid var(--theme-focus);
		outline-offset: -3px;
	}
</style>

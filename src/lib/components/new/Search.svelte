<script lang="ts">
	import ShieldCheck from '@lucide/svelte/icons/shield-check';
	import { debounce } from 'es-toolkit';
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import LocationNotice from '#lib/components/map-chrome/LocationNotice.svelte';
	import MapFilterChips from '#lib/components/map-chrome/MapFilterChips.svelte';
	import {
		getAdminAuthStore,
		getMapEditStore,
		getModalStore,
		getProposalsStore,
		getSearchInfo
	} from '#lib/utils/context.js';
	import { mapView } from '#lib/utils/map/map-filters.js';
	import { registerEphemeralOverlayDismisser } from '#lib/utils/overlay-stack.js';
	import { registerSearchFocus } from '#lib/utils/search-focus.js';
	import Suggestions from './Suggestions.svelte';

	const searchInfo = getSearchInfo();
	const modalStore = getModalStore();
	const adminAuthStore = getAdminAuthStore();
	const proposalsStore = getProposalsStore();
	const mapEdit = getMapEditStore();

	const phone = new MediaQuery('max-width: 47.99rem');
	const view = $derived(mapView(page.route.id));

	let inputEl = $state<HTMLInputElement | null>(null);
	let suggestionsEl = $state<HTMLElement | null>(null);
	let focused = $state(false);
	/** What is typed: ahead of the store, which waits for a pause. */
	let draft = $derived(searchInfo.queryValue);

	onMount(() => {
		const unregisterFocus = registerSearchFocus(() => {
			inputEl?.focus();
			inputEl?.select();
		});
		const unregisterDismiss = registerEphemeralOverlayDismisser(dismiss);
		return () => {
			unregisterFocus();
			unregisterDismiss();
		};
	});

	const commit = debounce((value: string) => {
		searchInfo.updateQuery({ category: null, type: 'query', value });
	}, 250);

	function handleInput(event: Event & { currentTarget: HTMLInputElement }) {
		const { value } = event.currentTarget;
		if (searchInfo.type === 'result') searchInfo.exitResultMode();
		draft = value;
		commit(value);
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && focused) {
			event.stopPropagation();
			dismiss();
		}
		if (event.key !== 'Enter' || draft.trim() === '') return;
		commit.flush();
		suggestionsEl?.querySelector<HTMLElement>('.suggestion')?.click();
	}

	function dismiss() {
		focused = false;
		inputEl?.blur();
	}

	function clear() {
		commit.cancel();
		searchInfo.clearSearch();
		draft = '';
		if (!focused && view !== 'home') void goto(resolve('map'));
	}

	const showEditorTools = $derived(adminAuthStore.canPublish || adminAuthStore.canReview);
	const editorLabel = $derived(
		proposalsStore.pendingCount > 0
			? `Open editor tools, ${proposalsStore.pendingCount} pending`
			: 'Open editor tools'
	);
</script>

<div class="search" class:searching={focused}>
	<div class="bar">
		{#if phone.current && focused}
			<button
				type="button"
				class="round"
				aria-label="Close search"
				onmousedown={(event) => {
					event.preventDefault();
					dismiss();
				}}
			>
				<DesignIcon name="back" size={22} />
			</button>
		{/if}
		<div class="field">
			{#if !(phone.current && focused)}
				<span class="glass"><DesignIcon name="search" /></span>
			{/if}
			<label class="sr-only" for="search">Search campus</label>
			<input
				type="text"
				role="searchbox"
				enterkeyhint="search"
				id="search"
				autocomplete="off"
				value={draft}
				bind:this={inputEl}
				oninput={handleInput}
				onkeydown={handleKeydown}
				onfocus={() => (focused = true)}
				onblur={() => (focused = false)}
				aria-controls="search-suggestions"
				aria-autocomplete="list"
				aria-haspopup="listbox"
				placeholder="Search a room, building or class"
			/>
			{#if draft !== ''}
				<button
					type="button"
					class="round clear"
					aria-label="Clear search"
					title="Clear search"
					onmousedown={(event) => event.preventDefault()}
					onclick={clear}
				>
					<DesignIcon name="close" />
				</button>
			{/if}
		</div>
		{#if showEditorTools && !focused}
			<button
				type="button"
				class="round editor"
				class:on={mapEdit.enabled}
				aria-haspopup="dialog"
				aria-label={editorLabel}
				title={mapEdit.enabled ? 'Editing' : 'Editor'}
				onclick={() => modalStore.openModal('editor-tools')}
			>
				<ShieldCheck size={18} aria-hidden="true" />
				{#if proposalsStore.pendingCount > 0}
					<span class="pending" aria-hidden="true">{proposalsStore.pendingCount}</span>
				{/if}
			</button>
		{/if}
	</div>

	{#if focused}
		<!-- svelte-ignore a11y_interactive_supports_focus -->
		<div
			id="search-suggestions"
			class="results"
			role="listbox"
			aria-label="Search suggestions"
			bind:this={suggestionsEl}
			onmousedown={(event) => event.preventDefault()}
		>
			<Suggestions
				query={searchInfo.isSearchMode() ? draft.trim() : ''}
				text={searchInfo.isSearchMode() ? searchInfo.queryValue.trim() : ''}
				onpick={dismiss}
			/>
		</div>
	{:else if view === 'home' || view === 'list'}
		<div class="filters"><MapFilterChips /></div>
		{#if phone.current}<LocationNotice />{/if}
	{/if}
</div>

<style>
	.search {
		position: absolute;
		top: 1rem;
		right: 1rem;
		left: 1rem;
		z-index: 25;
		display: flex;
		flex-direction: column;
		gap: 0.625rem;
		pointer-events: none;
	}

	.search > * {
		pointer-events: auto;
	}

	.bar {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	/* One search field everywhere: 48px tall, 20px icon, 16px text. */
	.field {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 0.625rem;
		box-sizing: border-box;
		min-width: 0;
		height: 3rem;
		padding-inline: 1rem;
		border-radius: var(--radius-full);
		background: var(--theme-surface);
		box-shadow: var(--shadow-control);
	}

	.field:focus-within {
		box-shadow: 0 0 0 2px var(--theme-focus);
	}

	.glass {
		display: inline-flex;
		color: var(--theme-accent-text);
	}

	input {
		flex: 1;
		min-width: 0;
		background: none;
		color: var(--theme-text);
		font-size: 1rem;
		line-height: 1.4;
		outline: none;
		text-overflow: ellipsis;
	}

	input::placeholder {
		color: var(--theme-text-muted);
		opacity: 1;
	}

	.round {
		position: relative;
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: var(--radius-full);
		color: var(--theme-text);
		cursor: pointer;
	}

	.round:hover {
		background: var(--theme-soft);
	}

	.round:focus-visible {
		outline: 3px solid var(--theme-focus);
	}

	.clear {
		margin-right: -0.75rem;
	}

	.editor {
		background: var(--theme-surface);
		box-shadow: var(--shadow-control);
		color: var(--theme-green-text);
	}

	.editor.on {
		background: var(--theme-accent-fill);
		color: #fff;
	}

	.pending {
		position: absolute;
		top: -0.25rem;
		right: -0.25rem;
		min-width: 1.25rem;
		padding-inline: 0.25rem;
		border-radius: var(--radius-full);
		background: var(--theme-accent-fill);
		color: #fff;
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1.25rem;
		text-align: center;
	}

	.results {
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
	}

	@media (max-width: 47.99rem) {
		/* Searching is a page of its own on a phone. */
		.searching {
			inset: 0;
			z-index: 45;
			padding: 0.75rem 1rem 0;
			background: var(--theme-page);
			pointer-events: auto;
		}

		.results {
			flex: 1;
			margin-inline: -1rem;
			padding: 0.5rem 1rem max(1rem, env(safe-area-inset-bottom, 0px));
		}

		/* The chips run off the edge of the screen. */
		.filters {
			margin-inline: -1rem;
		}

		.filters :global(.map-filter-chips__scroll) {
			margin-inline: 0;
			padding-inline: 1rem;
			scroll-padding-inline: 1rem;
			mask-image: none;
		}

		.filters :global(.map-filter-chips__more) {
			display: none;
		}
	}

	@media (min-width: 48rem) {
		.search {
			top: var(--map-edge);
			right: auto;
			left: var(--map-edge);
			width: var(--map-search-width);
		}

		.results {
			max-height: min(60vh, 30rem);
			padding: 1rem;
			border-radius: var(--radius-2xl);
			background: var(--theme-surface);
			box-shadow: var(--shadow-panel);
		}

		/* Right of the search field, off to the edge. */
		.filters {
			position: fixed;
			top: calc(var(--map-top, 0px) + var(--map-edge) + 0.125rem);
			right: 0;
			left: calc(var(--map-search-width) + var(--map-edge) * 2);
		}

		.editor {
			position: absolute;
			top: 0.125rem;
			left: calc(100% + 0.5rem);
		}

		.search:has(.editor) .filters {
			left: calc(var(--map-search-width) + var(--map-edge) * 2 + 3.25rem);
		}
	}

	/* Web: the field moves into the top bar, filters stay on the map. */
	@media (min-width: 64rem) {
		.search {
			position: fixed;
			top: 0.75rem;
			z-index: 31;
		}

		.field {
			background: var(--theme-soft);
			box-shadow: none;
		}

		.filters,
		.search:has(.editor) .filters {
			top: calc(var(--map-top, 0px) + var(--map-edge));
			right: var(--map-edge);
			left: calc(var(--map-search-width) + var(--map-edge) * 2);
		}
	}
</style>

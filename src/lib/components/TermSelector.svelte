<script lang="ts">
	import { onMount } from 'svelte';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import GraduationCap from '@lucide/svelte/icons/graduation-cap';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import { termFullLabel } from '#lib/utils/term/term-label.js';
	import { formatTermDateRange } from '#lib/utils/term/term-calendar.js';
	import { trapFocus } from '#lib/utils/focus-trap.js';
	import { portal } from '#lib/utils/portal.js';
	import { getTermStore } from '#lib/utils/context.js';
	import {
		registerEphemeralOverlayDismisser,
		openEphemeralOverlay
	} from '#lib/utils/overlay-stack.js';
	import type { TermWithCount } from '#lib/utils/types.js';
	import './map-chrome/map-chrome.css';

	type Props = {
		variant?: 'chip' | 'inline';
	};

	const { variant = 'chip' }: Props = $props();
	const termStore = getTermStore();

	let open = $state(false);
	let triggerEl = $state<HTMLButtonElement | null>(null);
	let panelEl = $state<HTMLDivElement | null>(null);
	let panelStyle = $state('');

	onMount(() => {
		const onOpenRequest = () => {
			if (!open) toggleOpen();
		};
		window.addEventListener('room-tba:open-term-picker', onOpenRequest);
		const unregisterDismiss = registerEphemeralOverlayDismisser(() => {
			open = false;
		});
		return () => {
			window.removeEventListener('room-tba:open-term-picker', onOpenRequest);
			unregisterDismiss();
		};
	});

	const active = $derived(termStore.activeTerm);

	const activeChipLabel = $derived(active ? termFullLabel(active) : 'Term');

	const activeDateRange = $derived(active ? formatTermDateRange(active) : null);

	function updatePanelPosition() {
		if (!open || !triggerEl) return;
		const rect = triggerEl.getBoundingClientRect();
		const width = Math.min(24 * 16, window.innerWidth - 16);
		const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);

		const gap = 6;
		const margin = 8;
		const panelHeight = panelEl?.offsetHeight ?? 0;

		const spaceBelow = window.innerHeight - rect.bottom - gap - margin;
		const spaceAbove = rect.top - gap - margin;

		let top: number;
		if (panelHeight > spaceBelow && spaceAbove > spaceBelow) {
			top = Math.max(margin, rect.top - gap - panelHeight);
		} else {
			top = rect.bottom + gap;
			const maxTop = window.innerHeight - margin - panelHeight;
			if (panelHeight > 0 && top > maxTop) {
				top = Math.max(margin, maxTop);
			}
		}

		panelStyle = `left: ${left}px; top: ${top}px; width: ${width}px;`;
	}

	$effect(() => {
		if (!open) return;
		updatePanelPosition();
		const handleLayout = () => updatePanelPosition();
		window.addEventListener('resize', handleLayout);
		window.addEventListener('scroll', handleLayout, true);
		return () => {
			window.removeEventListener('resize', handleLayout);
			window.removeEventListener('scroll', handleLayout, true);
		};
	});

	function toggleOpen() {
		if (!open) {
			openEphemeralOverlay(() => {
				open = true;
				queueMicrotask(updatePanelPosition);
			});
			return;
		}
		open = false;
	}

	function closePanel() {
		open = false;
	}

	function selectTerm(term: TermWithCount) {
		termStore.setTerm(term.id);
		closePanel();
	}

	$effect(() => {
		if (!open || !panelEl) return;
		return trapFocus(panelEl, { onEscape: closePanel });
	});

	function handleDocumentPointerDown(event: PointerEvent) {
		if (!open) return;
		const target = event.target;
		if (!(target instanceof Node)) return;
		if (triggerEl?.contains(target)) return;
		if (panelEl?.contains(target)) return;
		closePanel();
	}
</script>

<svelte:window onpointerdown={handleDocumentPointerDown} />

{#snippet options()}
	<p class="term-picker-title">
		<strong>Choose a semester</strong>
		Class schedules will change to match
	</p>
	{#each termStore.terms as term (term.id)}
		{@const isActive = termStore.activeTermId === term.id}
		{@const dateRange = formatTermDateRange(term)}
		<button
			type="button"
			class="term-picker-option"
			role="option"
			aria-selected={isActive}
			onclick={() => selectTerm(term)}
		>
			<span class="term-picker-option__copy">
				<span class="term-picker-option__label">{term.label}</span>
				{#if dateRange}<span class="term-picker-option__meta">{dateRange}</span>{/if}
			</span>
			{#if isActive}<DesignIcon name="check" />{/if}
		</button>
	{/each}
	<a class="term-picker-calendar-link" href="/map/calendar" onclick={closePanel}>
		<DesignIcon name="event" size={16} />
		View academic calendar
	</a>
{/snippet}

{#if termStore.terms.length > 0}
	{#if variant === 'inline'}
		<div
			class="term-inline relative flex flex-wrap items-center gap-2 rounded-lg px-2.5 py-2"
			title={active?.label ?? 'Academic term for class schedules'}
		>
			<span
				class="term-inline__label inline-flex items-center gap-1 text-[0.75rem] font-bold whitespace-nowrap"
			>
				<GraduationCap size={14} aria-hidden="true" />
				Schedule term
			</span>
			<button
				bind:this={triggerEl}
				type="button"
				class="term-inline__trigger inline-flex max-w-full min-w-0 flex-[1_1_12rem] cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.25 text-left focus-visible:-outline-offset-2"
				aria-expanded={open}
				aria-haspopup="listbox"
				aria-controls="term-picker-inline"
				aria-label={active?.label ?? 'Academic term for class schedules'}
				onclick={toggleOpen}
			>
				<span class="min-w-0 flex-auto truncate">{active?.label ?? 'Select term'}</span>
				<ChevronDown size={14} aria-hidden="true" />
			</button>
			{#if active && active.classCount > 0}
				<span class="term-inline__count text-[0.75rem] font-semibold whitespace-nowrap"
					>{active.classCount} classes campus-wide</span
				>
			{/if}
			{#if activeDateRange}
				<span class="term-inline__dates basis-full text-[0.6875rem] font-semibold"
					>{activeDateRange}</span
				>
			{/if}
			{#if open}
				<div
					bind:this={panelEl}
					id="term-picker-inline"
					class="term-picker-panel"
					style={panelStyle}
					use:portal
					role="listbox"
					aria-label="Academic term for class schedules"
				>
					{@render options()}
				</div>
			{/if}
		</div>
	{:else}
		<div class="term-filter-chip relative mt-[0vh]">
			<button
				bind:this={triggerEl}
				type="button"
				class="term-filter-chip__button map-chrome-chip"
				aria-expanded={open}
				aria-haspopup="listbox"
				aria-controls="term-picker-chip"
				aria-label={active?.label ?? 'Academic term for class schedules'}
				title={active?.label ?? 'Academic term for class schedules'}
				onclick={toggleOpen}
			>
				<GraduationCap size={14} aria-hidden="true" />
				<span class="max-w-[11rem] truncate">{activeChipLabel}</span>
				<ChevronDown size={14} class="term-filter-chip__chevron" aria-hidden="true" />
			</button>
			{#if open}
				<div
					bind:this={panelEl}
					id="term-picker-chip"
					class="term-picker-panel"
					style={panelStyle}
					use:portal
					role="listbox"
					aria-label="Academic term for class schedules"
				>
					{@render options()}
				</div>
			{/if}
		</div>
	{/if}
{/if}

<style>
	.term-filter-chip {
		flex: 0 0 auto;
		min-width: 0;
		max-width: min(100%, 15rem);
	}

	.term-filter-chip__button {
		cursor: pointer;
		max-width: 100%;
	}
	.term-filter-chip__button:focus-visible {
		outline: 2px solid var(--theme-accent-text, hsl(5, 53%, 32%));
		outline-offset: -2px; /* chips row clips outward rings */
	}
	.term-inline__trigger:focus-visible {
		outline: 2px solid var(--theme-accent-text, hsl(5, 53%, 32%));
	}

	.term-inline {
		border: 1px solid var(--theme-accent-border, hsl(5, 53%, 88%));
		background: var(--theme-accent-soft, hsl(5, 53%, 98%));
	}

	.term-inline__label {
		color: var(--theme-accent-text, hsl(5, 53%, 32%));
	}

	.term-inline__trigger {
		border: 1px solid var(--theme-border, hsl(0, 0%, 82%));
		background: var(--theme-surface, white);
		font: inherit;
		font-size: 0.8125rem;
		font-weight: 600;
		color: var(--theme-text, hsl(0, 0%, 16%));
	}

	.term-inline__count {
		color: var(--theme-text-2, hsl(0, 0%, 42%));
	}

	.term-inline__dates {
		color: var(--theme-text-2, hsl(0, 0%, 45%));
	}

	.term-picker-panel {
		position: fixed;
		z-index: 40;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		max-height: min(22rem, calc(100vh - 6rem));
		padding: 0.875rem 1rem 0.5rem;
		border-radius: var(--radius-2xl);
		background: var(--theme-surface);
		box-shadow: var(--shadow-panel);
		color: var(--theme-text);
		overflow-y: auto;
	}

	.term-picker-title {
		padding-bottom: 0.25rem;
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	.term-picker-title strong {
		display: block;
		color: var(--theme-text);
		font-size: 1rem;
		font-weight: 700;
		line-height: 1.3;
	}

	.term-picker-option {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		box-sizing: border-box;
		width: 100%;
		min-height: 2.75rem;
		padding-block: 0.5rem;
		border-bottom: 1px solid var(--theme-line);
		text-align: left;
		cursor: pointer;
	}

	.term-picker-option:hover .term-picker-option__label {
		color: var(--theme-accent-text);
	}

	.term-picker-option:focus-visible {
		outline: 3px solid var(--theme-focus);
		outline-offset: -3px;
	}

	.term-picker-option__copy {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
	}

	.term-picker-option__label {
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
	}

	.term-picker-option__meta {
		color: var(--theme-text-muted);
		font-size: 0.75rem;
		line-height: 1.4;
	}

	.term-picker-calendar-link {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		width: 100%;
		box-sizing: border-box;
		margin-top: 0.125rem;
		padding: 0.5rem 0.625rem;
		border: none;
		border-top: 1px solid var(--theme-border, hsl(0, 0%, 90%));
		border-radius: 0 0 0.625rem 0.625rem;
		background: none;
		text-align: left;
		font: inherit;
		font-size: 0.8125rem;
		font-weight: 600;
		color: var(--theme-accent-text, hsl(5, 53%, 32%));
	}

	.term-picker-calendar-link:hover,
	.term-picker-calendar-link:focus-visible {
		background: var(--theme-accent-soft, hsl(5, 53%, 98%));
	}

	.term-picker-calendar-link:focus-visible {
		outline: 2px solid var(--theme-accent-text, hsl(5, 53%, 32%));
		outline-offset: -2px;
	}
</style>

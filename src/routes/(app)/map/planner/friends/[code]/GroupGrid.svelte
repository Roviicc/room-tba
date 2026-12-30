<script lang="ts">
	import { tick } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { formatMinutesRange } from '#lib/utils/planner/format.js';
	import { CELL_MIN, GRID_FROM, GRID_CELLS, type FreeWindow } from '#lib/utils/planner/friends.js';
	import type { GroupMemberView } from '#lib/utils/planner/group-view.js';
	import SlotDetail from './SlotDetail.svelte';

	type Props = {
		counts: number[][];
		members: GroupMemberView[];
		selected: FreeWindow | null;
		onSelect: (slot: FreeWindow | null) => void;
	};
	const { counts, members, selected, onSelect }: Props = $props();
	const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
	const week = new MediaQuery('(min-width: 768px)');
	const compact = new MediaQuery('(max-width: 359px)');
	const large = new MediaQuery('(min-width: 420px)');
	const pageSize = $derived(compact.current ? 5 : large.current ? 10 : 8);
	const total = $derived(members.length);
	let day = $state(0);
	let first = $state(4);
	let cell = $state(4);
	let grid: HTMLDivElement;
	const currentDay = $derived(Math.min(day, counts.length - 1));
	const offset = $derived(Math.min(first, GRID_CELLS - pageSize));
	const last = $derived(offset + pageSize - 1);
	const activeCell = $derived(week.current ? cell : Math.max(offset, Math.min(last, cell)));
	const time = (i: number) => GRID_FROM + i * CELL_MIN;
	const range = (i: number) => formatMinutesRange(time(i), time(i + 1)).replace('–', ' to ');
	const label = (d: number, i: number) =>
		days[d] + ' ' + range(i) + ', ' + counts[d][i] + ' of ' + total + ' free';
	const matches = (d: number, i: number) =>
		selected?.dayIndex === d && selected.startMin <= time(i) && selected.endMin > time(i);
	const tone = (free: number) => (free === total ? 'all' : free > total / 2 ? 'most' : 'few');

	function pick(d: number, i: number) {
		day = d;
		cell = i;
		if (cell < offset || cell > last) first = Math.max(0, cell - 1);
		onSelect(
			matches(d, i) && selected && selected.endMin - selected.startMin === CELL_MIN
				? null
				: { dayIndex: d, startMin: time(i), endMin: time(i + 1) }
		);
	}
	function changeDay(d: number) {
		day = d;
		onSelect(null);
	}
	function page(dir: number) {
		first = Math.max(0, Math.min(GRID_CELLS - pageSize, offset + dir * pageSize));
		cell = first;
		onSelect(null);
	}
	export function reveal(slot: FreeWindow) {
		day = slot.dayIndex;
		cell = (slot.startMin - GRID_FROM) / CELL_MIN;
		if (cell < offset || cell > last) first = Math.max(0, cell - 1);
	}
	async function onKey(event: KeyboardEvent, d: number, i: number) {
		let nextDay = d,
			next = i;
		switch (event.key) {
			case 'Escape':
				if (!selected) return;
				onSelect(null);
				break;
			case 'ArrowUp':
				next -= week.current ? 2 : 1;
				break;
			case 'ArrowDown':
				next += week.current ? 2 : 1;
				break;
			case 'ArrowLeft':
			case 'ArrowRight': {
				const step = event.key === 'ArrowLeft' ? -1 : 1;
				if (week.current) {
					const column = Math.max(0, Math.min(counts.length * 2 - 1, d * 2 + (i % 2) + step));
					nextDay = Math.floor(column / 2);
					next = i - (i % 2) + (column % 2);
				} else nextDay += step;
				break;
			}
			case 'Home':
				next = 0;
				break;
			case 'End':
				next = GRID_CELLS - 1;
				break;
			default:
				return;
		}
		event.preventDefault();
		event.stopPropagation();
		day = Math.max(0, Math.min(counts.length - 1, nextDay));
		cell = Math.max(0, Math.min(GRID_CELLS - 1, next));
		if (cell < offset) first = cell;
		else if (cell > last) first = cell - pageSize + 1;
		if (!week.current && selected && !matches(day, cell)) onSelect(null);
		await tick();
		grid.querySelector<HTMLButtonElement>('[data-slot][tabindex="0"]')?.focus();
	}
</script>

<div bind:this={grid}>
	{#if week.current}
		<section class="group-card week" aria-label="Weekly availability">
			<header>
				<h2>People free</h2>
				<div class="legend">
					<span><b data-tone="all">{total}</b> All free</span>
					{#if total > 2}<span><b data-tone="most">{total - 1}</b> Most free</span>{/if}
					<span><b data-tone="few">0</b> Nobody</span>
				</div>
			</header>
			<div class="matrix" style:--days={counts.length}>
				<div></div>
				{#each counts as _, d (d)}
					<div class="weekday" class:active={selected?.dayIndex === d}>
						<strong>{days[d]}</strong><span>:00</span><span>:30</span>
					</div>
				{/each}
				{#each Array(GRID_CELLS / 2) as _, h (h)}
					{@const hour = GRID_FROM / 60 + h}
					<span class="hour">{hour % 12 || 12} {hour >= 12 ? 'PM' : 'AM'}</span>
					{#each counts as _, d (d)}
						{#each [h * 2, h * 2 + 1] as i (i)}
							<button
								type="button"
								data-slot
								data-tone={tone(counts[d][i])}
								tabindex={d === currentDay && i === activeCell ? 0 : -1}
								aria-label={label(d, i)}
								aria-pressed={matches(d, i)}
								onkeydown={(event) => onKey(event, d, i)}
								onclick={() => pick(d, i)}>{counts[d][i]}</button
							>
						{/each}
					{/each}
				{/each}
			</div>
		</section>
	{:else}
		<div class="days" role="group" aria-label="Choose day">
			{#each counts as _, d (d)}
				<button type="button" aria-pressed={currentDay === d} onclick={() => changeDay(d)}
					>{days[d]}</button
				>
			{/each}
		</div>
		<div class="group-card slots" role="group" aria-label="{days[currentDay]} availability">
			{#each counts[currentDay].slice(offset, last + 1) as free, j (offset + j)}
				{@const i = offset + j}
				{@const open = matches(currentDay, i)}
				<div class:open>
					<button
						type="button"
						data-slot
						aria-label={label(currentDay, i)}
						tabindex={activeCell === i ? 0 : -1}
						aria-pressed={open}
						onkeydown={(event) => onKey(event, currentDay, i)}
						onclick={() => pick(currentDay, i)}
					>
						<span>{range(i).replace(/(?<!:)\b\d{1,2}(?= (?:to|AM|PM))/g, '$&:00')}</span>
						<b data-tone={tone(free)}>{free} of {total} free</b>
					</button>
					{#if open && selected && selected.endMin - selected.startMin === CELL_MIN}
						<SlotDetail slot={selected} {members} inline onClose={() => onSelect(null)} />
					{/if}
				</div>
			{/each}
		</div>
		<div class="paging">
			<button type="button" disabled={offset === 0} onclick={() => page(-1)}>Earlier times</button>
			<button type="button" disabled={last === GRID_CELLS - 1} onclick={() => page(1)}
				>Later times</button
			>
		</div>
	{/if}
</div>

<style>
	.days,
	.paging {
		display: flex;
		align-items: center;
	}
	.days {
		margin: 4px 0 12px;
		background: var(--color-page);
		border-radius: 12px;
	}
	.days button,
	.paging button {
		flex: 1;
		min-height: 38px;
		border-radius: 12px;
		color: var(--color-muted);
		font-weight: 600;
	}
	.paging {
		margin-top: 10px;
	}
	.paging button {
		min-height: 32px;
		color: var(--group-brand);
	}
	.slots > div {
		position: relative;
	}
	.slots > div + div:not(.open)::before {
		content: '';
		position: absolute;
		inset: 0 14px auto;
		border-top: 1px solid var(--color-border);
	}
	.slots button {
		display: flex;
		justify-content: space-between;
		align-items: center;
		width: 100%;
		gap: 4px;
		padding: 8px 14px;
		min-height: 40px;
		text-align: left;
		font-weight: 600;
		border-radius: 12px;
	}
	.open {
		background: var(--group-selected);
		box-shadow: inset 0 0 0 1px var(--group-brand);
		border-radius: 12px;
		color: var(--group-brand);
	}
	.slots b,
	.legend b {
		display: inline-flex;
		justify-content: center;
		align-items: center;
		min-height: 24px;
		min-width: 24px;
		border-radius: 8px;
		font-size: 0.75rem;
		font-weight: 500;
	}
	.slots b {
		min-width: 80px;
		padding: 0 6px;
		flex-shrink: 0;
	}
	[data-tone='all'] {
		background: var(--group-available);
		color: var(--group-ok);
	}
	[data-tone='most'] {
		background: var(--group-partial);
		color: var(--group-warn);
	}
	[data-tone='few'] {
		background: var(--group-quiet);
		color: var(--color-muted);
	}
	.slots [data-tone='few'] {
		background: var(--color-page);
	}
	.days [aria-pressed='true'],
	.open button b,
	.matrix button[aria-pressed='true'] {
		background: var(--group-fill);
		color: white;
	}
	.week {
		padding: 14px 16px 16px;
	}
	header,
	.legend,
	.legend span {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}
	header {
		justify-content: space-between;
		margin-bottom: 6px;
	}
	h2 {
		font-size: 1.25rem;
		line-height: 1.75rem;
		font-weight: 700;
	}
	.legend {
		color: var(--color-muted);
		gap: 16px;
		font-size: 0.8125rem;
	}
	.matrix {
		display: grid;
		grid-template-columns: 48px repeat(calc(var(--days) * 2), minmax(0, 1fr));
		gap: 2px;
	}
	.weekday {
		grid-column: span 2;
		text-align: center;
		font-weight: 600;
	}
	.weekday.active {
		color: var(--group-brand);
	}
	.weekday {
		display: grid;
		grid-template-columns: 1fr 1fr;
	}
	.weekday strong {
		grid-column: span 2;
	}
	.weekday span {
		color: var(--color-muted);
		font-size: 0.75rem;
		font-weight: 400;
	}
	.hour {
		align-self: center;
		text-align: right;
		padding-right: 6px;
		font-size: 0.75rem;
		color: var(--color-muted);
	}
	.matrix button {
		border-radius: 8px;
		min-height: 42px;
		font-weight: 600;
	}
	.matrix button:focus-visible {
		position: relative;
		z-index: 1;
	}
	button:not(:disabled):not([aria-pressed='true']):hover {
		box-shadow: inset 0 0 0 1px var(--group-brand);
	}
	@media (min-width: 1100px) {
		.matrix button {
			min-height: clamp(44px, 5.33vh, 58px);
		}
	}
</style>

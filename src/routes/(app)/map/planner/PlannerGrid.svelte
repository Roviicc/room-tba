<script lang="ts">
	import { onMount } from 'svelte';
	import LineIcon from '#lib/components/map-chrome/LineIcon.svelte';
	import { sectionBlocks } from '#lib/utils/planner/conflicts.js';
	import { alternativeOfferings } from '#lib/utils/planner/alternatives.js';
	import { blockShape } from '#lib/utils/planner/block-shape.js';
	import { formatMinutesRange, formatSectionType } from '#lib/utils/planner/format.js';
	import type { Conflict, ScheduleBlock } from '#lib/utils/planner/conflicts.js';
	import type { PlannedSection } from '#lib/utils/planner/types.js';
	import type { ClassMapValue } from '#lib/utils/types.d.ts';
	import { getEscapeActions } from '#lib/utils/context.js';

	interface Props {
		embedded?: boolean;
		sections: PlannedSection[];
		conflicts: Conflict[];
		/** All class rows for the plan's courses — the source for drag targets (#506). */
		alternatives?: ClassMapValue[];
		/** Courses whose alternate-section lookup has finished (successfully or not). */
		resolvedAlternativeCourses?: string[];
		onremove: (courseCode: string, section: string) => void;
		onopenroom: (roomCode: string) => void;
		onswap?: (courseCode: string, toSections: ClassMapValue[]) => void;
	}

	const {
		embedded = false,
		sections,
		conflicts,
		alternatives = [],
		resolvedAlternativeCourses = [],
		onremove,
		onopenroom,
		onswap
	}: Props = $props();

	const DAYS = ['M', 'T', 'W', 'Th', 'F', 'S'];
	const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
	const allBlocks = $derived([
		...sections.flatMap((s) => sectionBlocks(s)),
		...alternatives.flatMap((row) =>
			sectionBlocks({
				courseCode: row.courseCode ?? '',
				section: row.section ?? '',
				type: row.type ?? '',
				schedule: row.schedule ?? [],
				roomCode: null,
				courseTitle: null
			})
		)
	]);

	const START_HOUR = $derived(
		Math.max(6, Math.min(7, ...allBlocks.map((b) => Math.floor(b.startMin / 60))))
	);
	const END_HOUR = $derived(
		Math.min(22, Math.max(17, ...allBlocks.map((b) => Math.ceil(b.endMin / 60))))
	);
	const TOTAL_MIN = $derived((END_HOUR - START_HOUR) * 60);
	const HOURS = $derived(Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i));
	// A campus day runs on Philippine time, including for students abroad.
	function campusClock() {
		const now = new Date(Date.now() + 8 * 60 * 60 * 1000);
		return { day: now.getUTCDay() - 1, minutes: now.getUTCHours() * 60 + now.getUTCMinutes() };
	}

	let clock = $state(campusClock());
	onMount(() => {
		const timer = setInterval(() => (clock = campusClock()), 30_000);
		return () => {
			clearInterval(timer);
			cleanup();
		};
	});
	let chosenDay = $state<number | null>(null);
	const windowStart = (day: number) => Math.max(0, Math.min(day - 1, DAYS.length - 3));
	const activeDay = $derived.by(() => {
		if (chosenDay !== null) return chosenDay;
		const today = Math.max(clock.day, 0);
		const start = windowStart(today);
		if (blocksByDay.slice(start, start + 3).some((day) => day.length)) return today;
		const firstMeeting = blocksByDay.findIndex((day) => day.length);
		return firstMeeting < 0 ? today : firstMeeting;
	});
	const firstDay = $derived(windowStart(activeDay));

	type GridBlock = ScheduleBlock & {
		key: string;
		roomCode: string | null;
		conflicted: boolean;
		col: number;
		colCount: number;
		boxTop: number;
		boxBottom: number;
		textTop: number;
		textBottom: number;
		clip: string;
	};

	function layoutLanes(items: GridBlock[]) {
		const sorted = [...items].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
		let cluster: GridBlock[] = [];
		let laneEnds: number[] = [];
		let clusterEnd = -1;
		const flush = () => {
			for (const item of cluster) item.colCount = laneEnds.length;
			cluster = [];
			laneEnds = [];
		};
		for (const item of sorted) {
			if (item.startMin >= clusterEnd) flush();
			let lane = laneEnds.findIndex((end) => end <= item.startMin);
			if (lane === -1) {
				lane = laneEnds.length;
				laneEnds.push(item.endMin);
			} else {
				laneEnds[lane] = item.endMin;
			}
			item.col = lane;
			cluster.push(item);
			clusterEnd = Math.max(clusterEnd, item.endMin);
		}
		flush();
	}

	const blockKey = (b: ScheduleBlock) =>
		`${b.courseCode}::${b.section}::${b.type}::${b.dayIndex}::${b.startMin}`;

	const conflictedKeys = $derived(
		new Set(conflicts.flatMap((c) => [blockKey(c.a), blockKey(c.b)]))
	);

	const blocksByDay = $derived.by(() => {
		const byDay: GridBlock[][] = DAYS.map(() => []);
		for (const section of sections) {
			for (const block of sectionBlocks(section)) {
				if (block.dayIndex < 0 || block.dayIndex >= DAYS.length) continue;
				byDay[block.dayIndex]?.push({
					...block,
					key: blockKey(block),
					roomCode: section.roomCode,
					conflicted: conflictedKeys.has(blockKey(block)),
					col: 0,
					colCount: 1,
					...blockShape(block.startMin, block.endMin)
				});
			}
		}
		for (const day of byDay) layoutLanes(day);
		return byDay;
	});

	let selectedKey = $state<string | null>(null);
	let detailTrigger: HTMLButtonElement | null = null;

	// --- Drag to switch section (#506) -------------------------------------
	type Drag = { courseCode: string; fromSection: string; fromKey: string };
	let drag = $state<Drag | null>(null);
	const escapeActions = getEscapeActions();
	let hoverGhost = $state<string | null>(null);
	let pointerPos = $state<{ x: number; y: number } | null>(null);

	let pointerId: number | null = null;
	let startX = 0;
	let startY = 0;
	let pending: { block: GridBlock; el: HTMLElement } | null = null;
	let longPress: ReturnType<typeof setTimeout> | null = null;
	let suppressClick = false;

	const THRESHOLD = 6;
	const LONG_PRESS_MS = 400;

	const ghostBlocksByDay = $derived.by(() => {
		const byDay: {
			dayIndex: number;
			startMin: number;
			endMin: number;
			ghostKey: string;
			roomCode: string | null;
			col: number;
			colCount: number;
		}[][] = DAYS.map(() => []);
		if (!drag) return byDay;
		const offerings = alternativeOfferings(alternatives, drag.courseCode, drag.fromSection);
		for (const offering of offerings) {
			// The lecture is shared across all of a course's lab offerings, so a ghost
			// at the lecture slot would show the lab key ("C-4L") over the lecture and
			// repeat for every offering. When an offering has a distinguishing lab/
			// recit, ghost only that; keep the lecture ghost for lecture-only offerings.
			const hasDistinguishing = offering.sections.some(
				(r) => (r.type ?? '').trim().toUpperCase() !== 'LEC'
			);
			for (const row of offering.sections) {
				if (hasDistinguishing && (row.type ?? '').trim().toUpperCase() === 'LEC') {
					continue;
				}
				const blocks = sectionBlocks({
					courseCode: row.courseCode ?? drag.courseCode,
					section: row.section ?? offering.section,
					type: row.type ?? '',
					schedule: row.schedule ?? [],
					roomCode: row.roomCode ?? null,
					courseTitle: row.courseTitle ?? null
				});
				for (const b of blocks) {
					if (b.dayIndex < 0 || b.dayIndex >= DAYS.length) continue;
					byDay[b.dayIndex]?.push({
						dayIndex: b.dayIndex,
						startMin: b.startMin,
						endMin: b.endMin,
						ghostKey: offering.section,
						roomCode: row.roomCode ?? null,
						col: 0,
						colCount: 1
					});
				}
			}
		}
		// Sections at the same day+time (e.g. HUM 3 C1 & C2, both WF 10:00) would
		// otherwise stack exactly and hide all but the top ghost. Split each shared
		// slot into side-by-side columns so every alternative stays droppable.
		for (const dayGhosts of byDay) {
			const bySlot = new Map<string, typeof dayGhosts>();
			for (const g of dayGhosts) {
				const slot = `${g.startMin}-${g.endMin}`;
				const list = bySlot.get(slot) ?? [];
				list.push(g);
				bySlot.set(slot, list);
			}
			for (const list of bySlot.values()) {
				list.forEach((g, i) => {
					g.col = i;
					g.colCount = list.length;
				});
			}
		}
		return byDay;
	});

	const hasGhostTargets = $derived(ghostBlocksByDay.some((dayGhosts) => dayGhosts.length > 0));
	const alternativesLoading = $derived(
		!!drag && !resolvedAlternativeCourses.includes(drag.courseCode)
	);

	function ghostAtPoint(x: number, y: number): string | null {
		return (
			document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-ghost]')?.dataset.ghost ?? null
		);
	}

	function beginDrag(block: GridBlock, el: HTMLElement, e: PointerEvent) {
		el.focus({ preventScroll: true });
		escapeActions.pushAction(() => cancelDrag(true));
		drag = {
			courseCode: block.courseCode,
			fromSection: block.section,
			fromKey: block.key
		};
		selectedKey = null;
		pointerPos = { x: e.clientX, y: e.clientY };
		// Stop the browser from scrolling the grid once a drag is underway.
		el.style.touchAction = 'none';
		// touch-action changes are ignored mid-gesture: once the finger moves the
		// browser pans the grid and fires pointercancel, killing the drag. Cancel
		// the pan directly with a non-passive touchmove preventer instead.
		el.addEventListener('touchmove', preventTouchScroll, { passive: false });
		try {
			el.setPointerCapture(e.pointerId);
		} catch {
			// capture unsupported — pointer events still bubble to the element
		}
	}

	function preventTouchScroll(e: TouchEvent) {
		e.preventDefault();
	}

	function cancelDrag(fromStack = false) {
		const trigger = pending?.el;
		cleanup(fromStack);
		trigger?.focus({ preventScroll: true });
	}

	function cleanup(fromEscape = false) {
		if (drag && !fromEscape) escapeActions.trigger(true);
		if (longPress) clearTimeout(longPress);
		longPress = null;
		if (pending && pointerId !== null) {
			pending.el.style.touchAction = '';
			pending.el.removeEventListener('touchmove', preventTouchScroll);
			try {
				pending.el.releasePointerCapture(pointerId);
			} catch {
				// capture may already be released
			}
		}
		if (drag) suppressClick = true;
		drag = null;
		hoverGhost = null;
		pointerPos = null;
		pointerId = null;
		pending = null;
	}

	function onBlockPointerDown(e: PointerEvent, block: GridBlock) {
		if (e.button > 0) return; // ignore right/middle click
		suppressClick = false; // clear any stale post-drag guard from a prior gesture
		pointerId = e.pointerId;
		startX = e.clientX;
		startY = e.clientY;
		pending = { block, el: e.currentTarget as HTMLElement };
		// Capture on press, before the movement threshold. Otherwise a quick
		// pointer can leave a short timetable block before its first move handler
		// gets to start the drag, so the gesture silently becomes a no-op.
		try {
			pending.el.setPointerCapture(e.pointerId);
		} catch {
			// capture unsupported — move/up events still bubble while in the block
		}
		if (e.pointerType !== 'mouse') {
			// Touch/pen: only a stationary long-press starts a drag, so a normal
			// tap still selects and a swipe still scrolls the grid.
			longPress = setTimeout(() => {
				longPress = null;
				if (pending) beginDrag(pending.block, pending.el, e);
			}, LONG_PRESS_MS);
		}
	}

	function onBlockPointerMove(e: PointerEvent) {
		if (pointerId === null || e.pointerId !== pointerId || !pending) return;
		const moved = Math.hypot(e.clientX - startX, e.clientY - startY);
		if (!drag) {
			if (e.pointerType === 'mouse') {
				if (moved > THRESHOLD) beginDrag(pending.block, pending.el, e);
			} else if (moved > THRESHOLD && longPress) {
				// Moved before the long-press fired — treat as a scroll, not a drag.
				clearTimeout(longPress);
				cleanup();
			}
			return;
		}
		e.preventDefault();
		pointerPos = { x: e.clientX, y: e.clientY };
		hoverGhost = ghostAtPoint(e.clientX, e.clientY);
	}

	function onBlockPointerUp(e: PointerEvent) {
		if (pointerId === null || e.pointerId !== pointerId) return;
		// The first move starts the drag and renders its ghosts. A quick mouse
		// gesture can then release directly over a ghost before a second move has
		// updated hoverGhost, so resolve the final pointer position again here.
		const targetGhost = ghostAtPoint(e.clientX, e.clientY) ?? hoverGhost;
		if (drag && targetGhost) {
			const target = alternativeOfferings(alternatives, drag.courseCode, drag.fromSection).find(
				(o) => o.section === targetGhost
			);
			if (target) onswap?.(drag.courseCode, target.sections);
		}
		cleanup();
	}

	function closeDetails() {
		selectedKey = null;
		detailTrigger?.focus({ preventScroll: true });
		detailTrigger = null;
	}

	function onBlockClick(
		block: GridBlock,
		event: MouseEvent & { currentTarget: HTMLButtonElement }
	) {
		// A cancelled drag can generate a trailing click. Keep keyboard activation working.
		if (suppressClick && event.detail > 0) {
			suppressClick = false;
			return;
		}
		if (selectedKey === block.key) {
			closeDetails();
			return;
		}
		selectedKey = block.key;
		detailTrigger = event.currentTarget;
		// A pointer click does not always move browser focus to the button.
		detailTrigger.focus({ preventScroll: true });
	}

	const hour12 = (hour: number) => ((hour + 11) % 12) + 1;
	const selected = $derived(
		selectedKey ? blocksByDay.flat().find((block) => block.key === selectedKey) : null
	);
	// Capture before the planner's native Escape listener and Svelte's delegated events.
	function handleKey(event: KeyboardEvent) {
		if (event.key !== 'Escape' || event.defaultPrevented || (!drag && !selected)) return;
		event.preventDefault();
		event.stopPropagation();
		if (drag) cancelDrag();
		else closeDetails();
	}

	const topPct = (min: number) => ((min - START_HOUR * 60) / TOTAL_MIN) * 100;
	const heightPct = (startMin: number, endMin: number) => ((endMin - startMin) / TOTAL_MIN) * 100;
</script>

<div class="week-grid" role="group" aria-label="Week timetable" onkeydowncapture={handleKey}>
	<div class="days" role="group" aria-label="Visible days">
		{#each DAY_NAMES as day, i (day)}
			{@const count = blocksByDay[i].length}
			<button
				type="button"
				aria-pressed={activeDay === i}
				aria-label="{day}, {count} {count === 1 ? 'class' : 'classes'}"
				class:scheduled={count > 0}
				onclick={() => {
					chosenDay = i;
					selectedKey = null;
				}}
			>
				{day}
			</button>
		{/each}
	</div>
	<p class="sr-only" id="planner-drag-hint">
		Select a class for details. Hold and drag onto a dashed section to switch.
	</p>
	<div class="timetable">
		<div class="planner-grid" class:dragging={!!drag} style:--hours={END_HOUR - START_HOUR}>
			<div class="planner-grid__time" aria-hidden="true">
				{#each [...HOURS, END_HOUR] as hour (hour)}
					<div class="planner-grid__hour">{hour12(hour)}</div>
				{/each}
			</div>
			{#each DAY_NAMES as day, dayIndex (day)}
				<div
					class="planner-grid__day"
					class:outside={dayIndex < firstDay || dayIndex >= firstDay + 3}
				>
					<div class="planner-grid__day-label" class:current={dayIndex === activeDay}>{day}</div>
					<div class="planner-grid__day-body">
						{#if clock.day === dayIndex && clock.minutes >= START_HOUR * 60 && clock.minutes < END_HOUR * 60}
							<div class="now" aria-hidden="true" style:top="{topPct(clock.minutes)}%"></div>
						{/if}
						{#each blocksByDay[dayIndex] as block (block.key)}
							<!-- While dragging, other blocks stop intercepting hit-tests so
							     elementFromPoint resolves to the ghost drop targets under the pointer.
							     The dragged block keeps pointer-events so its captured pointer stream
							     (move/up) keeps flowing — it only ever covers its own cell, never a ghost. -->
							<div
								class={[
									'planner-block absolute box-border flex [touch-action:pan-x_pan-y] flex-col',
									selectedKey === block.key && 'z-2',
									drag &&
										(drag.fromKey === block.key
											? 'pointer-events-auto opacity-40'
											: 'pointer-events-none')
								]}
								class:planner-block--conflict={block.conflicted}
								class:planner-block--lane={block.colCount > 1}
								style:top="{topPct(embedded ? block.boxTop : block.startMin)}%"
								style:height="{embedded
									? heightPct(block.boxTop, block.boxBottom)
									: heightPct(block.startMin, block.endMin)}%"
								style:left="calc({(block.col / block.colCount) * 100}% + 1px)"
								style:width="calc({100 / block.colCount}% - 2px)"
							>
								<button
									type="button"
									class="planner-block__label"
									data-type={block.type.trim().toUpperCase()}
									aria-expanded={selectedKey === block.key}
									aria-describedby="planner-drag-hint"
									style:clip-path={embedded ? block.clip : undefined}
									style:--pt={embedded ? (block.textTop - block.boxTop) / 60 : 0}
									style:--pb={embedded ? (block.boxBottom - block.textBottom) / 60 : 0}
									aria-label="{block.courseCode} {formatSectionType(block.type)} {block.section}"
									title="{block.courseCode} {block.type} {block.section}{block.roomCode
										? ` in ${block.roomCode}`
										: ''}, drag to switch section"
									onclick={(event) => onBlockClick(block, event)}
									onpointerdown={(e) => onBlockPointerDown(e, block)}
									onpointermove={onBlockPointerMove}
									onpointerup={onBlockPointerUp}
									onpointercancel={() => cleanup()}
								>
									<span class="block-course">{block.courseCode}</span>
									{#if block.colCount === 1}
										<span class="block-section"
											>{formatSectionType(block.type)} {block.section}</span
										>
										{#if block.roomCode}<span class="block-room">{block.roomCode}</span>{/if}
									{/if}
								</button>
							</div>
						{/each}

						{#if drag}
							{#each ghostBlocksByDay[dayIndex] as ghost (ghost.ghostKey + ghost.startMin)}
								<div
									class="planner-ghost absolute z-5 box-border flex cursor-copy items-center justify-center rounded-sm"
									class:planner-ghost--hover={hoverGhost === ghost.ghostKey}
									data-ghost={ghost.ghostKey}
									style:top="{topPct(ghost.startMin)}%"
									style:height="{heightPct(ghost.startMin, ghost.endMin)}%"
									style:left="calc({(ghost.col / ghost.colCount) * 100}% + 1px)"
									style:width="calc({100 / ghost.colCount}% - 2px)"
								>
									<span class="pointer-events-none text-[0.6875rem] font-bold"
										>{ghost.ghostKey}</span
									>
								</div>
							{/each}
						{/if}
					</div>
				</div>
			{/each}
		</div>
	</div>
	{#if selected}
		{@const block = selected}
		<div class="class-details" role="group" aria-label="Class details">
			<button class="close" type="button" aria-label="Close class details" onclick={closeDetails}
				><LineIcon name="Close" size={18} /></button
			>
			<strong>{block.courseCode} {formatSectionType(block.type)} {block.section}</strong>
			{#if block.conflicted}<span class="conflict">Conflict</span>{/if}
			<p>
				{DAY_NAMES[block.dayIndex]}
				{formatMinutesRange(block.startMin, block.endMin)}{block.roomCode
					? ' · ' + block.roomCode
					: ''}
			</p>
			<div class="flex gap-2">
				{#if block.roomCode}<button type="button" onclick={() => onopenroom(block.roomCode ?? '')}
						>Open room</button
					>{/if}
				<button
					type="button"
					onclick={() => {
						selectedKey = null;
						onremove(block.courseCode, block.section);
					}}>Remove</button
				>
			</div>
		</div>
	{/if}
</div>

{#if drag && pointerPos}
	<div
		class="planner-drag-pill pointer-events-none fixed z-40 [transform:translate(-50%,calc(-100%_-_0.75rem))] rounded-full px-2 py-1 text-[0.6875rem] font-semibold whitespace-nowrap"
		style:left="{pointerPos.x}px"
		style:top="{pointerPos.y}px"
		aria-hidden="true"
	>
		{drag.courseCode}
		{#if hoverGhost}
			→ {hoverGhost}
		{:else if alternativesLoading}
			(loading other sections…)
		{:else if !hasGhostTargets}
			(no scheduled alternate section)
		{:else}
			(drop on a section)
		{/if}
	</div>
{/if}

<style>
	.week-grid {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 8px;
		height: 100%;
		min-height: 0;
	}
	.days {
		display: none;
	}
	.timetable {
		container-type: size;
		flex: 1;
		overflow: auto;
		background: var(--theme-surface);
		border-radius: 16px;
		box-shadow: var(--shadow-card, var(--shadow-md));
	}
	.planner-grid {
		--head: 34px;
		--row: max(32px, calc((100cqh - var(--head) - 12px) / var(--hours)));
		display: grid;
		grid-template-columns: 52px repeat(6, minmax(0, 1fr));
	}
	.planner-grid__time {
		padding-top: var(--head);
		color: var(--theme-text-2);
		font-size: 12px;
		text-align: right;
		padding-right: 8px;
	}
	.planner-grid__hour {
		height: var(--row);
		line-height: 16px;
		transform: translateY(-8px);
	}
	.planner-grid__hour:last-child {
		height: 12px;
	}
	.planner-grid__day {
		min-width: 0;
	}
	.planner-grid__day-label {
		position: sticky;
		top: 0;
		z-index: 7;
		display: grid;
		place-items: center;
		background: var(--theme-surface);
		height: var(--head);
		font-size: 16px;
		font-weight: 600;
	}
	.current {
		color: var(--theme-accent-text);
	}
	.current::before {
		content: '';
		position: absolute;
		inset: 4px;
		z-index: -1;
		background: var(--theme-accent-soft);
		border-radius: 8px;
	}
	.planner-grid__day-body {
		position: relative;
		height: calc(var(--hours) * var(--row));
		border-left: 1px solid var(--theme-border);
		background: repeating-linear-gradient(
			to bottom,
			var(--theme-border) 0 1px,
			transparent 1px var(--row)
		);
		box-shadow: 0 1px var(--theme-border);
	}
	.now {
		position: absolute;
		z-index: 4;
		width: 100%;
		height: 2px;
		background: var(--color-red-500);
		pointer-events: none;
	}
	.now::before {
		content: '';
		position: absolute;
		left: -3px;
		top: -2px;
		width: 6px;
		height: 6px;
		background: inherit;
		border-radius: 100%;
	}
	.planner-block {
		padding-block: 1px;
	}
	.planner-block__label {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-height: 0;
		overflow: hidden;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		border-radius: 2px 8px 8px 2px;
		background: var(--theme-surface-3);
		border-left: 3px solid var(--theme-text-2);
		color: var(--theme-text);
		text-align: left;
		cursor: grab;
		padding: calc(var(--pt) * var(--row) + 3px) 5px calc(var(--pb) * var(--row) + 2px);
		font-size: 12px;
		line-height: 1.3;
	}
	.planner-block__label span {
		max-width: 100%;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		flex: none;
	}
	.block-course {
		font-weight: 600;
		font-size: 14px;
	}
	.planner-block__label[data-type='LEC'] {
		background: var(--lec);
		border-color: var(--lec-line);
	}
	.planner-block__label[data-type='LAB'] {
		background: var(--lab);
		border-color: var(--lab-line);
	}
	.planner-block__label[data-type='RCT'] {
		background: var(--rec);
		border-color: var(--rec-line);
	}
	.planner-block__label:focus-visible,
	.planner-block__label[aria-expanded='true'] {
		outline: 2px solid var(--theme-text);
		outline-offset: -2px;
	}
	.planner-block--conflict .planner-block__label {
		box-shadow: inset 0 0 0 2px var(--color-bad);
		background-image: repeating-linear-gradient(
			135deg,
			transparent 0 6px,
			rgb(180 30 30 / 0.1) 6px 10px
		);
	}
	.planner-block--lane .planner-block__label {
		padding-inline: 2px;
	}
	.planner-block--lane .block-course {
		white-space: normal;
		overflow-wrap: anywhere;
		font-size: 11px;
	}
	.class-details {
		z-index: 9;
		position: absolute;
		bottom: 8px;
		left: 50%;
		transform: translateX(-50%);
		width: min(360px, 100% - 16px);
		border-radius: 20px;
		background: var(--theme-surface);
		box-shadow: var(--shadow-lg);
		padding: 16px;
		font-size: 14px;
	}
	.class-details p {
		margin: 8px 0 12px;
		color: var(--theme-text-2);
	}
	.class-details button {
		cursor: pointer;
		padding: 0 12px;
		height: 38px;
		border-radius: 12px;
		background: var(--theme-accent-soft);
		color: var(--theme-accent-text);
		font-weight: 600;
	}
	.class-details .close {
		float: right;
		display: grid;
		place-items: center;
		height: 32px;
		width: 32px;
		padding: 0;
		border-radius: 50%;
	}
	.conflict {
		color: var(--color-bad);
		font-weight: 600;
	}
	@media (max-width: 719px) {
		.days {
			display: flex;
			flex: none;
			border-radius: 12px;
			background: var(--theme-surface);
		}
		.days button {
			height: 38px;
			position: relative;
			flex: 1;
			border-radius: 12px;
			cursor: pointer;
			font-weight: 600;
			font-size: 14px;
		}
		.days button[aria-pressed='true'] {
			background: var(--theme-accent-fill);
			color: white;
		}
		.days .scheduled::after {
			content: '';
			position: absolute;
			bottom: 7px;
			left: calc(50% - 2px);
			height: 4px;
			width: 4px;
			background: var(--theme-accent-text);
			border-radius: 50%;
		}
		.days [aria-pressed='true']::after {
			background: white;
		}
		.planner-grid:not(.dragging) {
			grid-template-columns: 34px repeat(3, minmax(0, 1fr));
		}
		.planner-grid:not(.dragging) .outside {
			display: none;
		}
		.planner-grid.dragging {
			grid-template-columns: 24px repeat(6, minmax(0, 1fr));
		}
		.planner-grid__day-label {
			font-size: 14px;
		}
		.block-course {
			font-size: 12px;
			font-weight: 500;
		}
		.block-section {
			display: none;
		}
		.planner-grid__hour {
			font-size: 12px;
		}
		.planner-block__label {
			padding-inline: 4px;
		}
	}
	.planner-ghost {
		border: 2px dashed var(--theme-border-strong, hsl(0, 0%, 55%));
		background: var(--theme-surface-translucent, hsl(0, 0%, 100%, 0.55));
		color: var(--theme-text, hsl(0, 0%, 25%));
	}

	.planner-ghost--hover {
		background: var(--theme-surface-translucent, hsl(140, 60%, 92%, 0.9));
		border-style: solid;
		box-shadow: 0 0 0 2px hsl(140, 60%, 35%);
	}

	.planner-drag-pill {
		background: hsl(0, 0%, 12%);
		color: white;
	}

	@media (prefers-reduced-motion: reduce) {
		.planner-ghost {
			transition: none;
		}
	}
</style>

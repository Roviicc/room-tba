<script lang="ts">
	import type { GroupMemberView } from '#lib/utils/planner/group-view.js';
	import type { FreeWindow } from '#lib/utils/planner/friends.js';
	import { formatMinutesRange } from '#lib/utils/planner/format.js';
	import LineIcon from '#lib/components/map-chrome/LineIcon.svelte';

	type Props = {
		slot: FreeWindow;
		members: GroupMemberView[];
		onClose: () => void;
		inline?: boolean;
	};
	const { slot, members, onClose, inline = false }: Props = $props();
	const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
	const busyBlock = (m: GroupMemberView) =>
		m.blocks.find(
			(b) => b.dayIndex === slot.dayIndex && b.startMin < slot.endMin && b.endMin > slot.startMin
		);
	const busy = $derived(members.filter(busyBlock));
	const free = $derived(members.filter((m) => !busyBlock(m)));
	const when = $derived(
		days[slot.dayIndex] + ', ' + formatMinutesRange(slot.startMin, slot.endMin).replace('–', ' to ')
	);
	const detail = (m: GroupMemberView) => {
		const b = busyBlock(m);
		if (!m.showClasses || !b?.courseCode) return m.name;
		return (
			m.name +
			' (' +
			[b.courseCode, b.section].filter(Boolean).join(' ') +
			(b.roomCode ? ', ' + b.roomCode : '') +
			')'
		);
	};
</script>

<section class:slot-inline={inline} aria-label="Who is free {when}" aria-live="polite">
	{#if !inline}
		<header>
			<div>
				<h2>{when}</h2>
				<p>{free.length} of {members.length} free</p>
			</div>
			<button
				type="button"
				class="group-action icon-only"
				onclick={onClose}
				aria-label="Close time details"><LineIcon name="Close" size={16} /></button
			>
		</header>
	{/if}
	<dl>
		<div>
			<dt>Free</dt>
			<dd>{free.map((m) => m.name).join(', ') || 'Nobody'}</dd>
		</div>
		<div>
			<dt>Busy</dt>
			<dd>{busy.map(detail).join(', ') || 'Nobody'}</dd>
		</div>
	</dl>
</section>

<style>
	section {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	header {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: 8px;
		padding-bottom: 12px;
		border-bottom: 1px solid var(--color-border);
	}
	h2 {
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.5rem;
	}
	header p {
		color: var(--group-brand);
	}
	dl {
		display: grid;
		gap: 10px;
		margin-top: 12px;
	}
	dl div {
		display: flex;
		gap: 8px;
	}
	dt {
		min-width: 72px;
		font-weight: 600;
		color: var(--color-muted);
	}
	div:first-child dt,
	.slot-inline div:first-child {
		color: var(--group-ok);
	}
	.slot-inline {
		padding: 0 14px 12px;
		color: var(--color-muted);
	}
	.slot-inline dl {
		display: flex;
		justify-content: space-between;
		margin: 0;
		flex-wrap: wrap;
	}
	.slot-inline dt {
		min-width: 0;
		font-weight: 400;
	}
	.slot-inline div:last-child {
		margin-left: auto;
	}
</style>

<script lang="ts">
	import type { GroupMemberView } from '#lib/utils/planner/group-view.js';
	import LineIcon from '#lib/components/map-chrome/LineIcon.svelte';

	type Props = {
		members: GroupMemberView[];
		hidden: Set<number>;
		onToggle: (id: number, on: boolean) => void;
		onMore: () => void;
	};
	const { members, hidden, onToggle, onMore }: Props = $props();
	const recent = (m: GroupMemberView) =>
		!!m.changedAt && Date.now() - new Date(m.changedAt).getTime() < 86400000;
	const visible = $derived(members.length > 3 ? members.slice(0, 2) : members);
</script>

<ul aria-label="People in this group">
	{#each visible as member (member.id)}
		<li>
			<label title={member.name}>
				<input
					type="checkbox"
					class="sr-only"
					checked={!hidden.has(member.id)}
					onchange={(event) => onToggle(member.id, event.currentTarget.checked)}
					aria-label={member.name}
				/>
				<span class="mark"
					>{#if !hidden.has(member.id)}<LineIcon name="Check" size={16} />{/if}</span
				>
				<span class="truncate">{member.name}</span>
				{#if recent(member)}<span
						class="dot"
						role="img"
						aria-label="Changed their schedule recently"
					></span>{/if}
			</label>
		</li>
	{/each}
	{#if visible.length < members.length}
		<li>
			<button type="button" onclick={onMore} aria-label="Show all {members.length} people"
				>+{members.length - visible.length} more</button
			>
		</li>
	{/if}
</ul>

<style>
	ul {
		display: flex;
		gap: 8px;
	}
	li {
		flex: 1;
		min-width: 0;
	}
	label,
	button {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-height: 32px;
		width: 100%;
		padding: 4px 8px;
		background: var(--group-surface);
		border-radius: 16px;
		font-size: 1rem;
		position: relative;
	}
	button {
		font-size: 0.875rem;
		font-weight: 600;
	}
	label:has(:focus-visible) {
		outline: 2px solid var(--theme-blue-text, #1159bd);
		outline-offset: 1px;
	}
	label:has(input:not(:checked)) {
		background: transparent;
	}
	.mark {
		display: grid;
		place-items: center;
		flex: 0 0 24px;
		height: 24px;
		border: 1px solid var(--group-field);
		border-radius: 6px;
		color: white;
		background: var(--group-surface);
	}
	input:checked + .mark {
		background: var(--group-fill);
		border-color: transparent;
	}
	.dot {
		width: 7px;
		height: 7px;
		background: var(--group-brand);
		border-radius: 50%;
		position: absolute;
		right: 4px;
		top: 1px;
	}
</style>

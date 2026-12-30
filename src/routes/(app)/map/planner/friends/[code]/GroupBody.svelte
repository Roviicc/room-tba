<script lang="ts">
	import { resolve } from '$app/paths';
	import { MediaQuery, SvelteSet } from 'svelte/reactivity';
	import LineIcon from '#lib/components/map-chrome/LineIcon.svelte';
	import GroupSearch from './GroupSearch.svelte';
	import { isHttpError } from '@sveltejs/kit';
	import { onMount, tick } from 'svelte';
	import {
		getGroup,
		getGroupVersion,
		getMe,
		removeMember
	} from '#lib/functions/planner-groups.remote.js';
	import { getFriendsStore, getTermStore, getToast } from '#lib/utils/context.js';
	import { formatMinutesRange } from '#lib/utils/planner/format.js';
	import {
		bestWindows,
		dayCount,
		freeCounts,
		sameClass,
		type BestWindow,
		type FreeWindow,
		CELL_MIN
	} from '#lib/utils/planner/friends.js';
	import {
		MAX_GROUP_MEMBERS,
		type GroupMemberView,
		type GroupView
	} from '#lib/utils/planner/group-view.js';
	import { timeAgo } from '#lib/utils/planner/time-ago.js';
	import FriendForm from '../FriendForm.svelte';
	import GroupGrid from './GroupGrid.svelte';
	import GroupHeader from './GroupHeader.svelte';
	import GroupMembers from './GroupMembers.svelte';
	import GroupMenu from './GroupMenu.svelte';
	import SlotDetail from './SlotDetail.svelte';
	import ShareSettings from './ShareSettings.svelte';
	import MemberList from './MemberList.svelte';

	const { view }: { view: GroupView } = $props();

	const toast = getToast();
	const termStore = getTermStore();
	const friends = getFriendsStore();
	const joined = $derived(friends.get(view.code));
	let looking = $state(false);
	const mobile = new MediaQuery('(max-width: 767px)');
	let joinSheet = $state<HTMLDialogElement>();
	let grid = $state<GroupGrid>();
	const full = $derived(view.members.length >= MAX_GROUP_MEMBERS);
	const offerJoin = $derived(!joined && !view.readOnly && !full);
	const hidden = new SvelteSet<number>();
	const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

	let selection = $state<FreeWindow | null>(null);
	let isOwner = $state(false);
	let list = $state<MemberList>();
	let shownAt = $state(Date.now());
	let offline = $state(false);
	let version: string | null = null;

	const checked = $derived(view.members.filter((m) => !hidden.has(m.id)));
	const days = $derived(dayCount(view.members.map((m) => m.blocks)));
	const selected = $derived(selection && selection.dayIndex < days ? selection : null);
	const counts = $derived(
		freeCounts(
			checked.map((m) => m.blocks),
			days
		)
	);
	const best = $derived(bestWindows(counts, checked.length));
	const everyone = $derived(best.length > 0 && best[0].free === checked.length);
	const same = $derived(
		sameClass(checked.filter((m) => m.showClasses).map((m) => ({ name: m.name, blocks: m.blocks })))
	);
	const term = $derived(termStore.terms.find((t) => t.id === view.termId));
	const termName = $derived(
		term?.semester === '1'
			? '1st sem'
			: term?.semester === '2'
				? '2nd sem'
				: term?.semester === 'midyear'
					? 'Midyear'
					: (term?.label ?? '')
	);
	const groupSize = $derived(
		`${view.members.length} ${view.members.length === 1 ? 'person' : 'people'}`
	);
	const latest = $derived(
		view.members.map((m) => m.updatedAt ?? '').reduce((a, b) => (a > b ? a : b), '')
	);
	const sub = $derived(
		offline
			? `Offline, showing ${new Date(shownAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
			: [termName, groupSize].filter(Boolean).join(' · ')
	);
	const heading = $derived(
		checked.length === 1
			? checked[0].name + '’s free time'
			: everyone
				? 'Everyone’s free'
				: 'Closest times'
	);

	const range = (w: FreeWindow) => formatMinutesRange(w.startMin, w.endMin).replace('–', ' to ');

	function toggle(id: number, on: boolean) {
		if (on) hidden.delete(id);
		else hidden.add(id);
		selection = null;
	}

	function selectBest(slot: BestWindow) {
		selection = slot;
		grid?.reveal(slot);
	}

	async function copyTimes() {
		const lines = best.map(
			(w) => DAYS[w.dayIndex] + ' ' + range(w) + ' · ' + w.free + ' of ' + checked.length + ' free'
		);
		try {
			await navigator.clipboard.writeText([view.name, ...lines].join('\n'));
			toast.show('Times copied. Paste the summary into your group chat.', 'success');
		} catch {
			toast.show("Couldn't copy free times.", 'error');
		}
	}

	const inviteTitle = $derived(
		view.members.length > 3 || !view.members.length
			? 'Join ' + view.name + '?'
			: 'Join ' +
					new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(
						view.members.map((m) => m.name)
					) +
					'?'
	);
	function showJoin() {
		if (mobile.current) joinSheet?.showModal();
		else {
			looking = false;
			void tick().then(() =>
				document.querySelector<HTMLInputElement>('.join input[autocomplete="given-name"]')?.focus()
			);
		}
	}
	function onJoined() {
		if (joinSheet?.open) joinSheet.close();
		void loadMe();
	}

	async function loadMe() {
		if (!joined) return;
		try {
			isOwner = (await getMe({ code: joined.code, token: joined.token })).isOwner;
		} catch (e) {
			if (isHttpError(e) && [401, 403, 404].includes(e.status)) {
				isOwner = false;
				friends.remove(view.code);
			}
		}
	}

	async function remove(member: GroupMemberView) {
		if (!joined || !confirm(`Remove ${member.name} from this group?`)) return;
		try {
			await removeMember({ code: joined.code, token: joined.token, memberId: member.id });
		} catch {
			toast.show("Couldn't remove them.", 'error');
		}
	}

	async function invite() {
		const url = `${location.origin}/map/planner/friends/${view.code}`;
		const text = 'Add your schedule to our group on Room TBA';
		try {
			if (navigator.share && matchMedia('(pointer: coarse)').matches) {
				await navigator.share({ text, url });
			} else {
				await navigator.clipboard.writeText(`${text}\n${url}`);
				toast.show('Link copied. Paste it in your group chat.', 'success');
			}
		} catch (error) {
			if ((error as Error).name !== 'AbortError') toast.show("Couldn't copy the link.", 'error');
		}
	}

	async function check() {
		await tick();
		void friends.publishAll();
		void loadMe();
		if (document.visibilityState !== 'visible') return;
		try {
			const stamp = getGroupVersion(view.code);
			await stamp.refresh();
			if (version !== null && stamp.current !== version) await getGroup(view.code).refresh();
			version = stamp.current ?? version;
			offline = false;
			shownAt = Date.now();
		} catch {
			offline = true;
		}
	}

	onMount(() => {
		void check();
		const poll = setInterval(check, 60_000);
		return () => clearInterval(poll);
	});
</script>

<svelte:document onvisibilitychange={check} />
<svelte:window ononline={check} onoffline={() => (offline = true)} />

<GroupHeader title={view.name} {sub}>
	{#snippet people()}
		<GroupMembers members={view.members} {hidden} onToggle={toggle} onMore={() => list?.open()} />
	{/snippet}
	{#snippet menu()}
		{#if joined}
			{#if !view.readOnly && !full}<button type="button" class="group-action" onclick={invite}
					>Invite</button
				>{/if}
			<GroupMenu
				membership={joined}
				{isOwner}
				name={view.name}
				onInvite={invite}
				onPeople={() => list?.open()}
			/>
		{:else if offerJoin && looking}
			<button type="button" class="group-action" onclick={showJoin}>Join group</button>
		{/if}
	{/snippet}
</GroupHeader>

{#if view.readOnly || (!joined && full)}
	<div role="status" class="group-card mb-4 p-4">
		{view.readOnly ? 'This term has ended. The group is read-only.' : 'This group is full.'}
		<a href={resolve('map/planner/friends')} class="font-semibold underline">Start a new group</a>
	</div>
{/if}

{#snippet form()}
	<FriendForm termId={view.termId} code={view.code} groupName={view.name} onDone={onJoined} />
{/snippet}

<div class="comparison">
	{#if !checked.length || !best.length}
		<div class="group-card group-status" role="status">
			{#if !checked.length}
				<h2>Who should we check?</h2>
				<p>Check at least one person to see free time.</p>
				<button type="button" class="group-action primary" onclick={() => hidden.clear()}
					>Select everyone</button
				>
			{:else}
				<h2>No free slots this week</h2>
				<p>Nobody has a free half hour from 7 AM to 7 PM this week.</p>
				<a class="group-action primary" href={resolve('map/planner')}>Back to Planner</a>
			{/if}
		</div>
	{:else}
		<section class="group-card best" aria-labelledby="group-best">
			<div class="summary-title">
				<h2 id="group-best">{heading}</h2>
				<button type="button" class="group-action copy" onclick={copyTimes}>
					<LineIcon name="Copy" /> Copy
				</button>
			</div>
			<ul class="suggestions" class:partial={!everyone}>
				{#each best as window (window.dayIndex + '-' + window.startMin)}
					<li>
						<button
							type="button"
							onclick={() => selectBest(window)}
							aria-label="{DAYS[window.dayIndex]} {range(
								window
							)}, {window.free} of {checked.length} free"
							aria-pressed={selected?.dayIndex === window.dayIndex &&
								selected?.startMin === window.startMin &&
								selected?.endMin === window.endMin}
						>
							<span class="short">{DAYS[window.dayIndex].slice(0, 3)}</span>
							<span class="long">{DAYS[window.dayIndex]}</span>
							<span class="time">{range(window)}</span>
							<span class="count">{window.free} of {checked.length}</span>
						</button>
					</li>
				{/each}
			</ul>
			{#if !everyone}<p class="mt-2 text-muted">
					No time works for everyone. These times fit the most people.
				</p>
			{:else}<p class="tablet-message mt-3 text-muted">
					{checked.length === 1 ? 'One schedule selected.' : 'Everyone can meet at these times.'}
				</p>{/if}
		</section>
		{#if !mobile.current || (selected && selected.endMin - selected.startMin > CELL_MIN)}
			<div class="group-card detail">
				{#if selected}
					<SlotDetail slot={selected} members={checked} onClose={() => (selection = null)} />
				{:else}
					<h2>Check a time</h2>
					<p class="mt-2 text-muted">Choose a half hour to see who is free.</p>
				{/if}
			</div>
		{/if}
		<div class="calendar">
			<GroupGrid
				bind:this={grid}
				{counts}
				members={checked}
				{selected}
				onSelect={(slot) => (selection = slot)}
			/>
		</div>
	{/if}

	{#if offerJoin && !looking}
		<section class="group-card join" aria-labelledby="group-join">
			<h2 id="group-join">{inviteTitle}</h2>
			{#if mobile.current}
				<div class="join-actions">
					<button type="button" class="group-action secondary" onclick={() => (looking = true)}
						>Just looking</button
					>
					<button type="button" class="group-action primary" onclick={showJoin}>Join group</button>
				</div>
			{:else}
				{@render form()}
				<button type="button" class="group-action secondary w-full" onclick={() => (looking = true)}
					>Just looking</button
				>
			{/if}
		</section>
	{/if}

	<div class="extras">
		{#if !view.readOnly && (joined || looking)}
			<GroupSearch termId={view.termId} members={checked} />
		{/if}
		{#if same.length}
			<section class="group-card p-4" aria-labelledby="group-same">
				<h2 id="group-same">Same class</h2>
				{#each same as entry (entry.label)}
					<div class="flex min-h-10 items-center justify-between gap-3">
						<span class="font-semibold">{entry.label}</span>
						<span class="text-right text-muted">{entry.names.join(', ')}</span>
					</div>
				{/each}
			</section>
		{/if}
		{#if joined && !view.readOnly}
			<ShareSettings membership={joined} />
		{/if}
		<div class="flex items-center justify-between gap-2 text-muted">
			<button type="button" class="group-action" onclick={() => list?.open()}>View people</button>
			{#if latest && !offline}<span>Updated {timeAgo(latest)}</span>{/if}
		</div>
	</div>
</div>

{#if offerJoin && mobile.current}
	<dialog bind:this={joinSheet} aria-labelledby="join-title">
		<div class="grabber"></div>
		<button
			class="group-action icon-only float-right"
			type="button"
			onclick={() => joinSheet?.close()}
			aria-label="Close"><LineIcon name="Close" /></button
		>
		<h2 id="join-title">Join {view.name}</h2>
		<p class="mb-4 text-muted">{term?.label ?? termName}</p>
		{@render form()}
	</dialog>
{/if}

<MemberList
	bind:this={list}
	members={view.members}
	{hidden}
	onToggle={toggle}
	onRemove={isOwner && joined ? remove : undefined}
/>

<style>
	.comparison {
		display: grid;
		gap: 12px;
		grid-template-columns: minmax(0, 1fr);
	}
	.comparison > * {
		min-width: 0;
	}
	h2 {
		font-size: 1rem;
		line-height: 1.5rem;
		font-weight: 600;
	}
	.best {
		padding: 9px 12px 12px;
	}
	.summary-title {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: 7px;
	}
	.summary-title h2 {
		padding-left: 2px;
	}
	.copy {
		padding: 4px 10px;
	}
	.suggestions {
		display: flex;
		gap: 8px;
	}
	.suggestions li {
		min-width: 0;
		flex: 1;
	}
	.suggestions button {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-direction: column;
		width: 100%;
		height: 100%;
		min-height: 46px;
		font-weight: 600;
		border-radius: 12px;
		background: var(--group-available);
		color: var(--group-ok);
		padding: 5px 2px;
	}
	.suggestions button:hover,
	.suggestions button[aria-pressed='true'] {
		box-shadow: inset 0 0 0 1px currentColor;
	}
	.partial button {
		background: var(--group-partial);
		color: var(--group-warn);
	}
	.long,
	.count,
	.tablet-message {
		display: none;
	}
	.time,
	.count {
		font-size: 0.75rem;
		line-height: 1rem;
		font-weight: 500;
	}
	.partial .count {
		display: inline-block;
	}
	.detail {
		padding: 16px;
	}
	.join {
		padding: 10px 12px;
		margin-top: 2px;
	}
	.join h2 {
		margin-bottom: 4px;
	}
	.join-actions {
		display: grid;
		gap: 8px;
		grid-template-columns: 1fr 1fr;
	}
	dialog {
		position: fixed;
		inset: auto 0 0;
		margin: 0 auto;
		width: 100%;
		max-width: 32rem;
		max-height: 94dvh;
		overflow-y: auto;
		overscroll-behavior: contain;
		background: var(--group-surface);
		color: var(--color-ink);
		border: 0;
		border-radius: 24px 24px 0 0;
		padding: 8px var(--gutter) calc(16px + env(safe-area-inset-bottom));
	}
	dialog::backdrop {
		background: rgb(19 14 13 / 65%);
	}
	dialog h2 {
		font-size: 1.25rem;
		line-height: 1.75rem;
	}
	.grabber {
		width: 36px;
		height: 4px;
		margin: 0 auto 12px;
		background: var(--color-muted);
		border-radius: 8px;
	}
	.extras {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 18px;
		margin-top: 4px;
	}
	.group-status {
		grid-column: 1/-1;
		width: 100%;
	}
	@media (min-width: 768px) {
		.comparison {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 16px 24px;
		}
		.best {
			padding: 16px;
		}
		.summary-title {
			margin-bottom: 16px;
		}
		.tablet-message {
			display: block;
		}
		.calendar,
		.join,
		.extras {
			grid-column: 1/-1;
		}
		.join {
			padding: 20px;
			max-width: 500px;
			width: 100%;
			justify-self: center;
		}
		.join h2 {
			margin-bottom: 16px;
		}
		.join > button {
			margin-top: 10px;
		}
	}
	@media (min-width: 1100px) {
		.comparison {
			grid-template-columns: 360px minmax(0, 1fr);
			gap: 20px 28px;
			align-items: start;
		}
		.calendar {
			grid-column: 2;
			grid-row: 1 / span 5;
		}
		.join,
		.extras {
			grid-column: 1;
		}
		.detail {
			min-height: 190px;
		}
		.suggestions {
			display: block;
		}
		.suggestions button {
			background: transparent;
			color: var(--color-ink);
			display: grid;
			grid-template-columns: 1fr auto;
			text-align: left;
			padding: 8px;
			min-height: 60px;
		}
		.suggestions li + li {
			border-top: 1px solid var(--color-border);
		}
		.short,
		.tablet-message {
			display: none;
		}
		.long {
			display: block;
			font-size: 1rem;
		}
		.time {
			font-size: 0.875rem;
			color: var(--color-muted);
			grid-column: 1;
		}
		.count {
			display: block;
			grid-column: 2;
			grid-row: 1 / span 2;
			padding: 7px 16px;
			border-radius: 12px;
			background: var(--group-available);
			color: var(--group-ok);
			font-size: 0.875rem;
		}
		.partial .count {
			background: var(--group-partial);
			color: var(--group-warn);
		}
	}
</style>

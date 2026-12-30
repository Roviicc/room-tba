<script lang="ts">
	import './friends.css';
	import { resolve } from '$app/paths';
	import { getFriendsStore, getTermStore } from '#lib/utils/context.js';
	import FriendForm from './FriendForm.svelte';
	import GroupHeader from './[code]/GroupHeader.svelte';

	const termStore = getTermStore();
	const friends = getFriendsStore();
	const termId = $derived(termStore.activeTermId);
	const closed = (date: string | null | undefined) =>
		!!date && new Date(date + 'Z').getTime() < Date.now();
	const openTerm = $derived(termStore.terms.find((t) => !closed(t.endsOn) && t.id !== termId));
	const mine = $derived(friends.memberships.filter((m) => m.termId === termId));
</script>

<section class="friends-screen" aria-label="Start a friends group">
	<div class="mx-auto max-w-[440px]">
		<GroupHeader
			title="Start a group"
			sub={termStore.activeTerm?.label ?? 'See when your friends are free'}
		/>
		<div class="mt-1">
			{#if mine.length > 0}
				<h2 class="mb-1 text-[0.9375rem] font-semibold text-ink">Your groups</h2>
				<ul class="group-card mb-5 list-none p-2">
					{#each mine as m (m.code)}
						<li>
							<a
								class="flex min-h-10 items-center justify-between rounded-lg px-1 text-[0.9375rem] text-ink hover:bg-border/60"
								href={resolve(`map/planner/friends/${m.code}`)}>{m.groupName || 'Friends group'}</a
							>
						</li>
					{/each}
				</ul>
				<h2 class="mb-3 text-[0.9375rem] font-semibold text-ink">Start another group</h2>
			{/if}
			{#if termId === null}
				<p class="text-sm text-muted">Loading terms…</p>
			{:else if closed(termStore.activeTerm?.endsOn)}
				<div class="group-card group-status">
					<h2>This term has ended</h2>
					<p>Groups for this term are read-only. Start a group for the open term instead.</p>
					{#if openTerm}<button
							type="button"
							class="group-action primary mb-3"
							onclick={() => openTerm && termStore.setTerm(openTerm.id)}
							>Use {openTerm.label}</button
						>{/if}
					<a class="group-action secondary" href={resolve('map/planner')}>Back to Planner</a>
				</div>
			{:else}
				<div class="group-card p-4"><FriendForm {termId} /></div>
			{/if}
		</div>
	</div>
</section>

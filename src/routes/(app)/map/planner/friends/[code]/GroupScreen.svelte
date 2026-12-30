<script lang="ts">
	import '../friends.css';
	import { resolve } from '$app/paths';
	import { getGroup } from '#lib/functions/planner-groups.remote.js';
	import GroupBody from './GroupBody.svelte';
	import GroupHeader from './GroupHeader.svelte';

	const { code }: { code: string } = $props();
</script>

<section class="friends-screen" aria-label="Friends schedule">
	<svelte:boundary>
		{#snippet pending()}
			<GroupHeader title="Friends schedule" />
			<div class="flex flex-col gap-3 overflow-hidden" aria-busy="true" aria-label="Loading group">
				<div class="flex gap-2">
					{#each [0, 1, 2, 3] as i (i)}
						<div
							class="h-8 flex-1 animate-pulse rounded-full bg-border motion-reduce:animate-none"
						></div>
					{/each}
				</div>
				<div class="h-28 animate-pulse rounded-lg bg-border motion-reduce:animate-none"></div>
				<div class="h-[27rem] animate-pulse rounded-lg bg-border motion-reduce:animate-none"></div>
			</div>
		{/snippet}
		{#snippet failed(error, reset)}
			<GroupHeader title="Friends schedule" />
			<div class="group-card group-status" role="alert">
				{#if (error as { status?: number }).status === 404}
					<h2>This link is unavailable</h2>
					<p>This link was reset or doesn't exist. Ask a friend for the new one.</p>
					<a class="group-action primary" href={resolve('map/planner')}>Back to Planner</a>
				{:else}
					<p class="text-[0.9375rem] text-ink">Couldn't load this group.</p>
					<button type="button" class="group-action primary" onclick={reset}>Try again</button>
				{/if}
			</div>
		{/snippet}
		{@const view = await getGroup(code)}
		<GroupBody {view} />
	</svelte:boundary>
</section>

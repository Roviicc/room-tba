<script lang="ts">
	import { goto } from '$app/navigation';
	import EntitySkeleton from '#lib/components/EntitySkeleton.svelte';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';
	import { focusSearch } from '#lib/utils/search-focus.js';

	/** A page still on its way, or one that is not coming. */
	type Props = { failed?: boolean; error?: unknown; retry?: () => void };
	let { failed = false, error, retry }: Props = $props();
	const missing = $derived((error as { status?: number } | undefined)?.status === 404);
</script>

{#if missing}
	<PanelHeader title="We can’t find this place" onclose="/map" />
	<p>The link may be old or mistyped, or the place was removed from the map.</p>
	<div class="pair">
		<Button onclick={() => void goto('/map').then(focusSearch)}>
			{#snippet icon()}<DesignIcon name="search" />{/snippet}
			Search for it
		</Button>
		<Button kind="secondary" href="/map/explore">
			{#snippet icon()}<DesignIcon name="explore" />{/snippet}
			Explore
		</Button>
	</div>
{:else if failed}
	<PanelHeader
		title="This page isn’t loading"
		detail="It may have moved, or the connection dropped."
		onclose="/map"
	/>
	<Button kind="secondary" onclick={() => (retry ? retry() : location.reload())}>
		{#snippet icon()}<DesignIcon name="retry" />{/snippet}
		Try again
	</Button>
{:else}
	<EntitySkeleton variant="detail" label="Loading…" />
{/if}

<style>
	p {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}
</style>

<script lang="ts">
	import EntitySkeleton from '#lib/components/EntitySkeleton.svelte';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';

	/** A page still on its way, or one that is not coming. */
	let { failed = false, retry }: { failed?: boolean; retry?: () => void } = $props();
</script>

{#if failed}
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

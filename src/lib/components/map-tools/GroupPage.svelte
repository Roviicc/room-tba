<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import { getMapToolsStore } from '#lib/utils/context.js';

	/** Places on one spot: no zoom can separate them, so pick from a list. */
	const mapToolsStore = getMapToolsStore();
</script>

<ul>
	{#each mapToolsStore.group?.places ?? [] as place (place.id)}
		<Row title={place.label} detail={place.kind}>
			{#snippet icon()}<DesignIcon name={place.icon} size={22} />{/snippet}
			{#snippet trailing()}
				<Button
					kind="soft"
					size="small"
					aria-label={`View ${place.label}`}
					onclick={() => {
						mapToolsStore.close();
						place.open();
					}}
				>
					View
				</Button>
			{/snippet}
		</Row>
	{/each}
</ul>

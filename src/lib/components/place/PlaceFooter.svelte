<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import EntityLastUpdated from '#lib/components/new/EntityLastUpdated.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { getAdminAuthStore, getContributeStore, getModalStore } from '#lib/utils/context.js';
	import { getTransitMapPath } from '#lib/utils/route/route-links.js';

	type Props = {
		type: string;
		name: string;
		/** The fields the form starts from, with the row's id and version. */
		edit: { id: number; version: number } & Record<string, unknown>;
		updatedAt?: string | null;
		lastEditedBy?: string | null;
		/** A page to print that marks this spot. */
		at?: { lat: number | null; lon: number | null } | null;
	};

	let { type, name, edit, updatedAt, lastEditedBy, at }: Props = $props();

	const modalStore = getModalStore();
	const adminAuthStore = getAdminAuthStore();
	const contribute = getContributeStore();

	// Chosen in "Fix a place": its form opens with it.
	$effect(() => {
		if (contribute.fixNext && contribute.takeFix()) modalStore.openModal('modify-suggestion', edit);
	});
</script>

<div class="actions">
	<Button kind="secondary" onclick={() => modalStore.openModal('modify-suggestion', edit)}>
		{#snippet icon()}<DesignIcon name="edit" />{/snippet}
		{adminAuthStore.canPublish ? 'Edit' : 'Suggest a fix'}
	</Button>
	{#if at?.lat != null && at.lon != null}
		<Button
			kind="secondary"
			href={getTransitMapPath({ lat: at.lat, lon: at.lon, name })}
			target="_blank"
			aria-label={`Printable map marking ${name}`}
		>
			{#snippet icon()}<DesignIcon name="map-line" />{/snippet}
			Printable map
		</Button>
	{/if}
</div>
<EntityLastUpdated
	{updatedAt}
	{lastEditedBy}
	entityType={type}
	entityId={edit.id}
	entityName={name}
/>

<style>
	.actions {
		display: grid;
		gap: 0.5rem;
	}
</style>

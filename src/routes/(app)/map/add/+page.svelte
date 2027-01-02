<script lang="ts">
	import { page } from '$app/state';
	import InfoPanel from '#lib/components/new/InfoPanel.svelte';
	import AddEventForm from '../add-event/AddEventForm.svelte';
	import AddBuildingForm from './AddBuildingForm.svelte';
	import AddDormForm from './AddDormForm.svelte';
	import AddOrganizationForm from './AddOrganizationForm.svelte';
	import AddPlaceForm from './AddPlaceForm.svelte';
	import AddRoomForm from './AddRoomForm.svelte';
	import { ADD_TYPES } from './types.js';

	const type = $derived(ADD_TYPES.find((t) => t === page.url.searchParams.get('type')) ?? 'place');
</script>

<InfoPanel>
	{#if type === 'place'}
		<AddPlaceForm />
	{:else if type === 'building'}
		<AddBuildingForm />
	{:else if type === 'dorm'}
		<AddDormForm />
	{:else if type === 'organization'}
		<AddOrganizationForm />
	{:else if type === 'room'}
		<AddRoomForm />
	{:else if type === 'event'}
		<AddEventForm />
	{/if}
</InfoPanel>

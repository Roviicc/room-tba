<script lang="ts">
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';
	import {
		getAdminAuthStore,
		getEscapeActions,
		getModalStore,
		getSearchInfo
	} from '#lib/utils/context.js';
	import ModalContent from './ModalContent.svelte';
	import BuildingModifyForm from './forms/BuildingModifyForm.svelte';
	import CollegeModifyForm from './forms/CollegeModifyForm.svelte';
	import DivisionModifyForm from './forms/DivisionModifyForm.svelte';
	import DormModifyForm from './forms/DormModifyForm.svelte';
	import EventModifyForm from './forms/EventModifyForm.svelte';
	import OrgModifyForm from './forms/OrgModifyForm.svelte';
	import PlaceModifyForm from './forms/PlaceModifyForm.svelte';
	import RoomModifyForm from './forms/RoomModifyForm.svelte';

	const searchInfo = getSearchInfo();
	const modalStore = getModalStore();
	const adminAuthStore = getAdminAuthStore();
	const escapeActions = getEscapeActions();
	const title = $derived(adminAuthStore.canPublish ? 'Edit' : 'Suggest a fix');
	const dataRecord = $derived(modalStore.getDataRecord());
</script>

<ModalContent className="grid max-w-105 content-start gap-3 overflow-y-auto p-5" label={title}>
	<PanelHeader
		{title}
		detail={searchInfo.queryValue || undefined}
		onclose={() => escapeActions.trigger()}
	/>
	{#if dataRecord !== null}
		{#if searchInfo.category === 'building'}
			<BuildingModifyForm {...dataRecord} />
		{:else if searchInfo.category === 'college'}
			<CollegeModifyForm {...dataRecord} />
		{:else if searchInfo.category === 'division'}
			<DivisionModifyForm {...dataRecord} />
		{:else if searchInfo.category === 'dorm'}
			<DormModifyForm {...dataRecord} />
		{:else if searchInfo.category === 'organization'}
			<OrgModifyForm {...dataRecord} />
		{:else if searchInfo.category === 'place'}
			<PlaceModifyForm {...dataRecord} />
		{:else if searchInfo.category === 'room'}
			<RoomModifyForm {...dataRecord} />
		{:else if searchInfo.category === 'event'}
			<EventModifyForm {...dataRecord} />
		{/if}
	{/if}
</ModalContent>

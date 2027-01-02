<script lang="ts">
	import { isHttpError, type RemoteForm } from '@sveltejs/kit';
	import { type Snippet, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { parseSpot } from '#lib/utils/map/dropped-pin.js';
	import Form from '#lib/components/new/forms/Form.svelte';
	import Input from '#lib/components/new/forms/Input.svelte';
	import InputField from '#lib/components/new/forms/InputField.svelte';
	import InputIssues from '#lib/components/new/forms/InputIssues.svelte';
	import { getAdminAuthStore, getMapStore, getToast } from '#lib/utils/context.js';
	import AddHeader from './AddHeader.svelte';
	import type { AddType } from './types.js';

	interface Props {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		remote: RemoteForm<any, { published: boolean; id: number | null }>;
		type: AddType;
		pin?: boolean;
		children: Snippet;
	}
	const { remote, type, pin = true, children }: Props = $props();

	const map = getMapStore();
	const toast = getToast();
	const adminAuthStore = getAdminAuthStore();
</script>

<div
	class="add"
	{@attach pin
		? () => {
				const stop = map.startPickingPin();
				// Opened from a spot on the map: the pin starts there.
				untrack(() => {
					const at = parseSpot(page.url.searchParams.get('at'));
					if (!at) return;
					map.pickPin({ lat: at.lat, lng: at.lon });
					map.centerMarker([at.lon, at.lat]);
				});
				return stop;
			}
		: undefined}
>
	<AddHeader {type} {pin} />
	<Form
		submitLabel={adminAuthStore.canPublish ? 'Add it' : undefined}
		{...remote.enhance(async (form) => {
			try {
				if (!(await form.submit())) return toast.show('Some fields need fixing', 'error');
				const result = remote.result;
				toast.show(result?.published ? 'Added to the map.' : "Thanks, we'll review it.", 'success');
				await goto(result?.id ? resolve(`map/${type}s/${result.id}`) : resolve('map'));
			} catch (e) {
				toast.show(isHttpError(e) ? e.body.message : "Couldn't send it.", 'error');
			}
		})}
	>
		{#if adminAuthStore.isLoggedIn}
			<Input {...remote.fields.meta.submitterName.as('hidden', adminAuthStore.displayName ?? '')} />
		{:else}
			<InputField>
				<label for="submitter-name">Your name</label>
				<Input {...remote.fields.meta.submitterName.as('text')} id="submitter-name" />
				<InputIssues issues={remote.fields.meta.submitterName.issues()} />
			</InputField>
		{/if}
		{@render children()}
		{#if pin}
			{#if map.draftPin}
				<Input {...remote.fields.body.lat.as('hidden', map.draftPin.lat)} />
				<Input {...remote.fields.body.lon.as('hidden', map.draftPin.lon)} />
			{/if}
			<InputIssues issues={remote.fields.body.lat.issues()} />
		{/if}
	</Form>
</div>

<style>
	.add {
		display: grid;
		gap: 0.75rem;
	}
</style>

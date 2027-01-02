<script lang="ts">
	import { page } from '$app/state';
	import InfoPanel from '#lib/components/new/InfoPanel.svelte';
	import PageStatus from '#lib/components/place/PageStatus.svelte';
	import ClassesList from './ClassesList.svelte';
	import CoursePage from './CoursePage.svelte';

	const course = $derived(page.url.searchParams.get('course'));
</script>

<svelte:head>
	<title>{course ?? 'Classes'} | Room TBA</title>
</svelte:head>

<InfoPanel>
	{#if course}
		<svelte:boundary>
			{#snippet pending()}<PageStatus />{/snippet}
			{#snippet failed(error, retry)}<PageStatus failed {error} {retry} />{/snippet}
			<CoursePage {course} section={page.url.searchParams.get('section')} />
		</svelte:boundary>
	{:else}
		<ClassesList />
	{/if}
</InfoPanel>

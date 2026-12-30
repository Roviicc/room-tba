<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import type { Snapshot } from '@sveltejs/kit';
	import FinalExamsScreen from './FinalExamsScreen.svelte';

	let filter = $state('');
	let returnToToday = $state(false);
	afterNavigate(({ from, type }) => {
		returnToToday = type === 'link' && from?.route.id === '/(app)/map/today';
	});
	export const snapshot: Snapshot<string> = {
		capture: () => filter,
		restore: (value) => {
			filter = value;
		}
	};
</script>

<FinalExamsScreen bind:filter {returnToToday} />

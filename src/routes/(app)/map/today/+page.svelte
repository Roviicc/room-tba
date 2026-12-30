<script lang="ts">
	import type { Snapshot } from '@sveltejs/kit';
	import TodayScreen from './TodayScreen.svelte';

	let selectedDate = $state<string | null>(null);
	let routing = $state(false);

	export const snapshot: Snapshot<{ date: string | null; routing: boolean }> = {
		capture: () => ({ date: selectedDate, routing }),
		restore: (value) => {
			selectedDate = value.date;
			routing = value.routing;
		}
	};
</script>

<TodayScreen bind:selectedDate bind:routing />

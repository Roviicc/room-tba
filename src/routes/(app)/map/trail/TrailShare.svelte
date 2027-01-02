<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { copyTextToClipboard } from '#lib/utils/clipboard.js';
	import { getToast } from '#lib/utils/context.js';

	const { label }: { label: string } = $props();
	const toastStore = getToast();

	async function share() {
		try {
			if (navigator.share) {
				await navigator.share({ title: label, url: location.href });
				return;
			}
			await copyTextToClipboard(location.href);
			toastStore.show(`Copied link for ${label}.`, 'success');
		} catch (error) {
			if (error instanceof DOMException && error.name === 'AbortError') return;
			toastStore.show(`Couldn't share ${label}.`, 'error');
		}
	}
</script>

<Button kind="secondary" onclick={share}>
	{#snippet icon()}<DesignIcon name="share" />{/snippet}
	Share
</Button>

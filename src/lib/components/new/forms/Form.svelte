<script lang="ts">
	import { delay } from 'es-toolkit';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import ProposalLicenseNote from '#lib/components/editor/ProposalLicenseNote.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import type { HTMLFormAttributes } from 'svelte/elements';

	interface Props extends HTMLFormAttributes {
		children: Snippet;
		/** What sending it does. */
		submitLabel?: string;
	}
	const { children, submitLabel = 'Send for review', ...props }: Props = $props();

	const formAttachment: Attachment<HTMLFormElement> = (form) => {
		return () => {
			form.reset();
			delay(1000);
			console.log('removing from the DOM');
		};
	};
</script>

<form {...props} class="grid gap-3" {@attach formAttachment}>
	{@render children()}
	<Button type="submit">
		{#snippet icon()}<DesignIcon name="check" />{/snippet}
		{submitLabel}
	</Button>
	<ProposalLicenseNote />
</form>

<script lang="ts">
	import { getAdminAuthStore, getMapToolsStore } from '#lib/utils/context.js';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Notice from '#lib/components/ui/Notice.svelte';
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';
	import Row from '#lib/components/ui/Row.svelte';

	/** A suggestion is in: what happens to it next. */
	let { onclose }: { onclose: () => void } = $props();
	const adminAuthStore = getAdminAuthStore();
	const mapToolsStore = getMapToolsStore();
</script>

<PanelHeader title="Thanks, we got it" {onclose} />
<Notice
	icon="check"
	title="Waiting for review"
	detail="An editor will check it before it shows up for everyone."
/>
{#if !adminAuthStore.isLoggedIn}
	<ul>
		<Row title="Want credit for it?" detail="Sign in to keep your suggestions together">
			{#snippet icon()}<DesignIcon name="star" size={22} />{/snippet}
			{#snippet trailing()}
				<Button kind="soft" size="small" onclick={() => adminAuthStore.openLogin()}>Sign in</Button>
			{/snippet}
		</Row>
	</ul>
{/if}
<div class="pair">
	<Button onclick={onclose}>Done</Button>
	<Button kind="secondary" onclick={() => mapToolsStore.show('suggestions')}>My suggestions</Button>
</div>

<style>
	.pair {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.5rem;
	}
</style>

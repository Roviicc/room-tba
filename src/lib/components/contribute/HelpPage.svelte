<script lang="ts">
	import { onMount } from 'svelte';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import { getHelpWanted } from '#lib/functions/contribute.remote.js';
	import { getAdminAuthStore, getContributeStore, getMapToolsStore } from '#lib/utils/context.js';
	import { loadOpenPendingProposals } from '#lib/utils/proposals/client.js';

	/** Every way to help the map, most of them a minute long. */
	const adminAuthStore = getAdminAuthStore();
	const contributeStore = getContributeStore();
	const mapToolsStore = getMapToolsStore();

	const WAYS = [
		{ label: 'Add a place', icon: 'pin', go: '/map/add?type=place' },
		{ label: 'Fix a place', icon: 'edit', go: () => mapToolsStore.show('fix') },
		{ label: 'Add a photo', icon: 'image', go: () => mapToolsStore.show('photo-of') },
		{ label: 'Report a jeep', icon: 'jeepney', go: '/map/transit' },
		{ label: 'Add a room', icon: 'class', go: '/map/add?type=room' },
		{ label: 'Add your org', icon: 'organization', go: '/map/add?type=organization' }
	];

	let waiting = $state<string | null>(null);
	onMount(async () => {
		const rows = await loadOpenPendingProposals({
			preferServer: adminAuthStore.isLoggedIn
		}).catch(() => []);
		const changes = rows.filter((row) => row.status === 'needs_changes').length;
		waiting =
			[
				rows.length > changes && `${rows.length - changes} waiting`,
				changes && `${changes} needs changes`
			]
				.filter(Boolean)
				.join(', ') || 'Nothing sent yet';
	});
</script>

<div class="ways">
	{#each WAYS as { label, icon, go } (label)}
		<svelte:element
			this={typeof go === 'string' ? 'a' : 'button'}
			class="way"
			role={typeof go === 'string' ? undefined : 'button'}
			type={typeof go === 'string' ? undefined : 'button'}
			href={typeof go === 'string' ? go : undefined}
			onclick={typeof go === 'string' ? undefined : go}
		>
			<DesignIcon name={icon} size={22} />
			{label}
		</svelte:element>
	{/each}
</div>
<svelte:boundary>
	{#snippet pending()}{/snippet}
	{#snippet failed()}{/snippet}
	{@const wanted = await getHelpWanted()}
	{#if wanted.length > 0}
		<section aria-labelledby="help-wanted">
			<h3 id="help-wanted">Needs your help</h3>
			<ul>
				{#each wanted as { missing, icon: name, target } (target.kind)}
					<Row title={target.name} detail={missing}>
						{#snippet icon()}<DesignIcon {name} size={22} />{/snippet}
						{#snippet trailing()}
							<Button
								kind="soft"
								size="small"
								aria-label={`Add to ${target.name}`}
								onclick={() => {
									contributeStore.target = target;
									contributeStore.fromHub = true;
									mapToolsStore.show('suggest');
								}}
							>
								Add
							</Button>
						{/snippet}
					</Row>
				{/each}
			</ul>
		</section>
	{/if}
</svelte:boundary>
<ul>
	<Row title="My suggestions" detail={waiting ?? 'Checking…'}>
		{#snippet icon()}<DesignIcon name="list" size={22} />{/snippet}
		{#snippet trailing()}
			<Button
				kind="soft"
				size="small"
				aria-label="See my suggestions"
				onclick={() => mapToolsStore.show('suggestions')}
			>
				See
			</Button>
		{/snippet}
	</Row>
</ul>

<style>
	.ways {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.5rem;
	}

	.way {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.375rem;
		box-sizing: border-box;
		min-height: 4.125rem;
		padding: 0.625rem 0.25rem;
		border: 1px solid var(--theme-line);
		border-radius: var(--radius-xl);
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1.3;
		text-align: center;
		cursor: pointer;
	}

	.way > :global(:first-child) {
		color: var(--theme-accent-text);
	}

	.way:hover {
		background: var(--theme-soft);
	}

	.way:focus-visible {
		outline: 3px solid var(--theme-focus);
	}

	h3 {
		font-weight: 600;
		line-height: 1.3;
	}
</style>

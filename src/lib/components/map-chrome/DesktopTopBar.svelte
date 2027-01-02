<script lang="ts">
	import { page } from '$app/state';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import { campusCommunity } from '#lib/campus.config.js';
	import { primaryTab, PRIMARY_TABS } from '#lib/utils/map/primary-tabs.js';
	import AppMenu from '../status-bar/AppMenu.svelte';

	let menuOpen = $state(false);
	/** The open menu is the one "you are here"; mute the tab under it. */
	const active = $derived(menuOpen ? null : primaryTab(page.route.id));
</script>

<!-- The search field sits on the left of this bar; see Search.svelte. -->
<header class="desktop-top-bar" aria-label="App navigation">
	<nav aria-label="Primary">
		{#each PRIMARY_TABS as tab (tab.id)}
			<a
				href={tab.path}
				class:active={active === tab.id}
				aria-current={active === tab.id ? 'page' : undefined}
			>
				<DesignIcon name={`${tab.id}-line`} />
				{tab.label}
			</a>
		{/each}
		<a
			href={campusCommunity.gradesimUrl}
			target="_blank"
			rel="noopener"
			title="Open Elbi GradeSim to plan grades and compute GWA"
		>
			<DesignIcon name="external" />
			GradeSim
		</a>
		<AppMenu bind:open={menuOpen} variant="bar" />
	</nav>
</header>

<style>
	header {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		box-sizing: border-box;
		height: var(--desktop-top-bar-height);
		padding-inline: 1.5rem;
		border-bottom: 1px solid var(--theme-line);
		background: var(--theme-surface);
		color: var(--theme-text);
	}

	nav {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	a {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		height: 2.75rem;
		padding-inline: 1rem;
		border-radius: var(--radius-full);
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
	}

	a:hover {
		background: var(--theme-soft);
	}

	.active,
	.active:hover {
		background: var(--theme-accent-soft);
		color: var(--theme-accent-text);
	}

	a:focus-visible {
		outline: 3px solid var(--theme-focus);
	}

	/* Small laptops: keep clear of the search field. */
	@media (max-width: 71.99rem) {
		nav {
			gap: 0.25rem;
		}

		a {
			padding-inline: 0.625rem;
		}
	}
</style>

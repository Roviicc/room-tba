<script lang="ts">
	import { page } from '$app/state';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import { primaryTab, PRIMARY_TABS } from '#lib/utils/map/primary-tabs.js';
	import AppMenu from '../status-bar/AppMenu.svelte';

	let menuOpen = $state(false);
	/** While the menu is open it is the one "you are here"; the tab under it
	 * must not also look selected. */
	const active = $derived(menuOpen ? null : primaryTab(page.route.id));
</script>

<nav class="mobile-bottom-nav" aria-label="Primary">
	{#each PRIMARY_TABS as tab (tab.id)}
		<a
			href={tab.path}
			class="item"
			class:active={active === tab.id}
			aria-current={active === tab.id ? 'page' : undefined}
		>
			<span class="icon"><DesignIcon name={`${tab.id}-line`} size={22} /></span>
			<span class="label">{tab.label}</span>
		</a>
	{/each}
	<AppMenu bind:open={menuOpen} />
</nav>

<style>
	.mobile-bottom-nav {
		pointer-events: auto;
		box-sizing: border-box;
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		width: 100%;
		/* 72px, plus the phone's own home bar. */
		height: var(--mobile-bottom-nav-height);
		padding-bottom: env(safe-area-inset-bottom, 0px);
		border-top: 1px solid var(--theme-line);
		background: var(--theme-surface);
	}

	/* AppMenu ships its own chip styling for the status bar; here it has to read
     as the fourth tab, so its trigger shares every rule with the tabs. */
	.mobile-bottom-nav :global(.app-menu) {
		min-width: 0;
	}

	.item,
	.mobile-bottom-nav :global(.app-menu button.app-menu__trigger) {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.1875rem;
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
		height: 100%;
		margin: 0;
		padding: 0.625rem 0 0;
		border: none;
		border-radius: 0;
		background: transparent;
		box-shadow: none;
		color: var(--theme-text-muted);
		font: inherit;
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1.3;
		cursor: pointer;
	}

	.icon,
	.mobile-bottom-nav :global(.app-menu__trigger-icon),
	.mobile-bottom-nav :global(.app-menu__trigger > .avatar) {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		width: 3.375rem;
		height: 2rem;
		border-radius: var(--radius-full);
	}

	.active,
	.mobile-bottom-nav :global(.app-menu button.app-menu__trigger[aria-expanded='true']) {
		color: var(--theme-text);
	}

	.active .icon,
	.mobile-bottom-nav :global(.app-menu__trigger[aria-expanded='true'] .app-menu__trigger-icon) {
		background: var(--theme-accent-soft);
		color: var(--theme-accent-text);
	}

	.item:focus-visible,
	.mobile-bottom-nav :global(.app-menu button.app-menu__trigger:focus-visible) {
		outline: 3px solid var(--theme-focus);
		outline-offset: -3px;
	}

	.label,
	.mobile-bottom-nav :global(.app-menu__trigger-label) {
		overflow: hidden;
		max-width: 100%;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* Phone landscape (Jakob audit macro 14): every pixel of height is map, so
     the bar goes icon-only at 44px with four tabs. Labels stay in
     the DOM, visually hidden, so each tab keeps its accessible name. */
	@media (orientation: landscape) and (max-height: 500px) {
		.mobile-bottom-nav {
			grid-template-columns: repeat(4, minmax(0, 5.5rem));
			justify-content: center;
			column-gap: 0.75rem;
			height: calc(2.75rem + env(safe-area-inset-bottom, 0px));
			padding-inline: max(0.5rem, env(safe-area-inset-left, 0px))
				max(0.5rem, env(safe-area-inset-right, 0px));
		}

		.item,
		.mobile-bottom-nav :global(.app-menu button.app-menu__trigger) {
			position: relative;
			justify-content: center;
			padding: 0;
		}

		.label,
		.mobile-bottom-nav :global(.app-menu__trigger-label) {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}
</style>

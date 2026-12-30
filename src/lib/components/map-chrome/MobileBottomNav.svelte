<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import AppMenu from '../status-bar/AppMenu.svelte';
	import { activeDestination } from './student-navigation.js';

	const links = [
		{ href: resolve('map'), label: 'Map' },
		{ href: resolve('map/today'), label: 'Today' },
		{ href: resolve('map/planner'), label: 'Planner' }
	];
	let menuOpen = $state(false);
	const current = $derived(menuOpen ? null : activeDestination(page.route.id));
</script>

<nav class="mobile-bottom-nav" aria-label="Primary">
	{#each links as link (link.href)}
		{@const active = current === link.label}
		<a href={link.href} aria-current={active ? 'page' : undefined}>
			<span
				aria-hidden="true"
				style:--icon={`url(/ui/${link.label.toLowerCase()}-${active ? 'filled' : 'line'}.svg)`}
			></span>
			{link.label}
		</a>
	{/each}
	<AppMenu mobile bind:open={menuOpen} />
</nav>

<style>
	.mobile-bottom-nav {
		pointer-events: auto;
		margin-inline: auto;
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		width: min(100% - 32px, 416px);
		padding: 4px;
		height: 60px;
		background: var(--theme-surface, #fff);
		border-radius: 999px;
		box-shadow:
			0 2px 8px #170b061a,
			0 8px 24px #170b0612;
	}
	.mobile-bottom-nav a,
	.mobile-bottom-nav :global(.app-menu__trigger) {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 52px;
		gap: 2px;
		border: 0;
		border-radius: 999px;
		background: transparent;
		text-decoration: none;
		color: var(--theme-text, #211b1a);
		font:
			600 12px/16px Figtree,
			sans-serif;
	}
	.mobile-bottom-nav a:hover,
	.mobile-bottom-nav :global(.app-menu__trigger:hover) {
		background: var(--theme-surface-2, #f5f2f2);
	}
	.mobile-bottom-nav a[aria-current],
	.mobile-bottom-nav :global(.app-menu__trigger[aria-expanded='true']) {
		background: var(--theme-surface-3, #ebe7e6);
		color: var(--theme-accent-text, #801919);
	}
	.mobile-bottom-nav a span,
	.mobile-bottom-nav :global(.profile-icon) {
		display: block;
		width: 24px;
		height: 24px;
		background: currentColor;
		mask: var(--icon) center/contain no-repeat;
	}
</style>

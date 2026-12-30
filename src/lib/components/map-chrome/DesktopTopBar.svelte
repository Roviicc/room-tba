<script lang="ts">
	import { resolve } from '$app/paths';
	import { activeDestination } from './student-navigation.js';
	import { page } from '$app/state';
	import { getAdminAuthStore } from '#lib/utils/context.js';
	import AppMenu from '../status-bar/AppMenu.svelte';

	const adminAuthStore = getAdminAuthStore();

	const links = [
		{ href: resolve('map'), label: 'Map' },
		{ href: resolve('map/today'), label: 'Today' },
		{ href: resolve('map/planner'), label: 'Planner' }
	];
	const current = $derived(activeDestination(page.route.id));

	function handleSignIn() {
		if (adminAuthStore.username) {
			adminAuthStore.openAccountSettings();
			return;
		}
		adminAuthStore.openLogin('signin');
	}

	const signInLabel = $derived(adminAuthStore.username ? 'Account' : 'Sign in');
</script>

<header
	class="desktop-top-bar pointer-events-auto z-[1] box-border flex h-[var(--desktop-top-bar-height,4rem)] w-full shrink-0 items-center justify-between gap-3 px-[clamp(0.75rem,1.5vw,1.25rem)] py-0"
	aria-label="App navigation"
>
	<a
		href={resolve('map')}
		class="desktop-top-bar__brand m-0 inline-flex cursor-pointer items-center gap-2 border-none p-0 text-left no-underline"
		aria-label="Room TBA home"
	>
		<img
			src="/ui/room-tba.png"
			alt=""
			width="40"
			height="40"
			class="size-10 rounded-xl"
			decoding="async"
		/>
		<span
			class="desktop-top-bar__title text-[length:clamp(0.95rem,1.15vw,1.09rem)] leading-none font-bold"
			>Room TBA<small class="mt-1 block text-xs font-normal">by UPLB Tools</small></span
		>
	</a>

	<nav class="flex min-w-0 flex-wrap items-center justify-end gap-[4px]" aria-label="Primary">
		{#each links as link (link.href)}
			{@const active = current === link.label}
			<a
				href={link.href}
				class="desktop-top-bar__link m-0 cursor-pointer rounded-[10px] border-none px-[clamp(0.5rem,0.9vw,0.75rem)] py-[0.45rem] no-underline"
				class:desktop-top-bar__link--active={active}
				aria-current={active ? 'page' : undefined}
			>
				<span
					aria-hidden="true"
					style:--icon={`url(/ui/${link.label.toLowerCase()}-${active ? 'filled' : 'line'}.svg)`}
				></span>
				{link.label}
			</a>
		{/each}
		<AppMenu />
		<button
			type="button"
			class="desktop-top-bar__signin m-[0_0_0_4px] cursor-pointer rounded-[10px] border-none px-[clamp(0.75rem,1.2vw,1rem)] py-[0.45rem]"
			onclick={handleSignIn}
		>
			{signInLabel}
		</button>
	</nav>
</header>

<style>
	.desktop-top-bar {
		background: var(--theme-surface-2, #f9f6f6);
		border-bottom: 1px solid var(--theme-border, hsl(5 12% 88%));
	}

	.desktop-top-bar__brand {
		background: transparent;
	}

	.desktop-top-bar__title {
		font-family: Figtree, system-ui, sans-serif;
		color: var(--theme-text, #211b1a);
	}

	.desktop-top-bar__link span {
		width: 20px;
		height: 20px;
		mask: var(--icon) center/contain no-repeat;
		background: currentColor;
	}
	.desktop-top-bar__link {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		background: transparent;
		color: var(--theme-text, #332529);
		font: inherit;
		font-size: clamp(0.8125rem, 0.95vw, 0.875rem);
	}

	.desktop-top-bar__link--active {
		background: var(--theme-accent-soft, #feeaea);
	}

	.desktop-top-bar__link:hover {
		background: var(--theme-accent-soft, #feeaea);
	}

	.desktop-top-bar__signin {
		background: var(--theme-accent-fill, #8d1437);
		color: #fff;
		font: inherit;
		font-size: clamp(0.8125rem, 0.95vw, 0.875rem);
	}
</style>

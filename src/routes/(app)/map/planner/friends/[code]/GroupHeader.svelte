<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';
	import LineIcon from '#lib/components/map-chrome/LineIcon.svelte';

	type Props = { title: string; sub?: string; menu?: Snippet; people?: Snippet };
	const { title, sub = '', menu, people }: Props = $props();
</script>

<header>
	<a href={resolve('map/planner')} aria-label="Back to planner" title="Back to planner">
		<LineIcon name="Back" size={24} />
	</a>
	<div class="identity">
		<h1>{title}</h1>
		{#if sub}<p>{sub}</p>{/if}
	</div>
	{#if people}
		<div class="people">{@render people()}</div>
	{/if}
	{@render menu?.()}
</header>

<style>
	header {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 16px 6px;
		padding: 10px 0 12px;
	}
	a {
		display: grid;
		width: 32px;
		height: 32px;
		margin-left: -4px;
		place-items: center;
		color: var(--color-muted);
		border-radius: 50%;
	}
	a:hover {
		background: var(--group-quiet);
	}
	.identity {
		min-width: 0;
		flex: 1;
		margin-left: 2px;
		overflow-wrap: anywhere;
	}
	h1 {
		font-size: 1.25rem;
		font-weight: 700;
		line-height: 1.75rem;
	}
	p {
		color: var(--color-muted);
	}
	.people {
		order: 1;
		flex-basis: 100%;
		min-width: 0;
	}
	@media (min-width: 768px) {
		header {
			padding: 16px 0;
			flex-wrap: nowrap;
			gap: 14px;
		}
		h1 {
			font-size: 1.5rem;
			line-height: 2rem;
		}
		.people {
			order: 0;
			flex: 0 1 min(43%, 360px);
		}
	}
	@media (min-width: 1100px) {
		header {
			padding: 24px 0;
		}
	}
</style>

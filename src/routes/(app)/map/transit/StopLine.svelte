<script lang="ts">
	import type { JeepneyRoute } from '#lib/constants/map/jeepney-routes.js';
	import { routeDisplay } from '#lib/utils/transit/transit-display.js';

	/** Every stop in riding order, strung on the route's own line. */
	type Props = {
		route: JeepneyRoute;
		/** Singled out with a note, such as the walk to it. */
		marked?: { index: number; note: string } | null;
		href: (index: number) => string;
	};

	let { route, marked = null, href }: Props = $props();
</script>

<ol style:--route={routeDisplay(route).color}>
	{#each route.stops as stop, i (i)}
		<li>
			<a class:marked={marked?.index === i} href={href(i)}>
				<span class="name">{stop.name}</span>
				{#if marked?.index === i}<span class="note">{marked.note}</span>{/if}
			</a>
		</li>
	{/each}
</ol>

<style>
	a {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		box-sizing: border-box;
		width: 100%;
		min-height: 2.25rem;
		padding: 0.5rem 0.625rem 0.5rem 2.625rem;
		border-radius: 0.5rem;
		font-size: 0.875rem;
		line-height: 1.4;
		text-align: left;
	}

	a:hover {
		background: var(--theme-soft);
	}

	a:focus-visible {
		outline: 3px solid var(--theme-focus);
		outline-offset: -3px;
	}

	/* The line, then the stop on it. */
	a::before,
	a::after {
		content: '';
		position: absolute;
		left: 1.25rem;
		translate: -50% 0;
	}

	a::before {
		inset-block: 0;
		width: 0.375rem;
		background: var(--route);
	}

	li:first-child a::before {
		top: 50%;
	}

	li:last-child a::before {
		bottom: 50%;
	}

	a::after {
		top: 50%;
		box-sizing: border-box;
		width: 0.75rem;
		height: 0.75rem;
		border: 3px solid var(--route);
		border-radius: 50%;
		background: var(--theme-surface);
		translate: -50% -50%;
	}

	.marked,
	.marked:hover {
		background: var(--theme-accent-soft);
		color: var(--theme-accent-text);
		font-weight: 600;
	}

	.marked::after {
		width: 1.125rem;
		height: 1.125rem;
		border-width: 5px;
	}

	.name {
		flex: 1;
		min-width: 0;
	}

	.note {
		flex: none;
	}
</style>

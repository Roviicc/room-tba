<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';

	/** Where a button leads: a page, or something to do here. */
	type Go = string | (() => void);
	type Props = {
		title: string;
		detail?: string;
		/** Set when the card or sheet is labelled by this title. */
		titleId?: string;
		onback?: Go;
		/** The page this one belongs to, named over the title. */
		parent?: { label: string; go: Go };
		onclose?: Go;
	};

	let { title, detail, titleId, onback, parent, onclose }: Props = $props();
</script>

{#snippet control(go: Go, name: 'back' | 'close', label: string)}
	{#if typeof go === 'string'}
		<a class="icon" href={go} aria-label={label}><DesignIcon {name} size={24} /></a>
	{:else}
		<button type="button" class="icon" aria-label={label} onclick={go}>
			<DesignIcon {name} size={24} />
		</button>
	{/if}
{/snippet}

<header data-own-back={Boolean(onback) || undefined}>
	{#if onback}{@render control(onback, 'back', 'Back')}{/if}
	<div>
		{#if parent}
			{#if typeof parent.go === 'string'}
				<a class="parent" href={parent.go}><DesignIcon name="back" size={16} />{parent.label}</a>
			{:else}
				<button type="button" class="parent" onclick={parent.go}>
					<DesignIcon name="back" size={16} />
					{parent.label}
				</button>
			{/if}
		{/if}
		<h2 id={titleId} class:big={parent}>{title}</h2>
		{#if detail}<p>{detail}</p>{/if}
	</div>
	{#if onclose}{@render control(onclose, 'close', 'Close')}{/if}
</header>

<style>
	header {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}

	div {
		flex: 1;
		min-width: 0;
	}

	h2 {
		font-size: 1.25rem;
		font-weight: 700;
		line-height: 1.25;
	}

	p {
		margin-top: 0.125rem;
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	/* 18px of the sheet, 44px to tap. */
	.parent {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		margin-bottom: 0.125rem;
		color: var(--theme-accent-text);
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
		cursor: pointer;
	}

	.parent::after {
		content: '';
		position: absolute;
		inset: -0.8125rem -0.25rem;
	}

	.parent:hover {
		text-decoration: underline;
	}

	/* The icon is 24px; the margin gives back the rest of its 44px tap area. */
	.icon {
		flex-shrink: 0;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2.75rem;
		height: 2.75rem;
		margin: -0.625rem;
		border-radius: var(--radius-full);
		cursor: pointer;
	}

	@media (min-width: 64rem) {
		.big {
			font-size: 1.625rem;
			line-height: 1.2;
		}
	}

	.icon:hover {
		background: var(--theme-soft);
	}

	:is(a, button):focus-visible {
		outline: 3px solid var(--theme-focus);
	}
</style>

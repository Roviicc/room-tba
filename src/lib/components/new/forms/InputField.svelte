<script lang="ts">
	import type { Snippet } from 'svelte';

	const { children }: { children: Snippet } = $props();
</script>

<div>{@render children()}</div>

<style>
	div {
		display: grid;
		gap: 0.375rem;
		min-width: 0;
		font-size: 0.875rem;
		line-height: 1.3;
	}

	div > :global(label) {
		font-weight: 600;
	}

	/* Inputs, text areas and lists, the same as ui/Field. */
	div > :global(.form-control) {
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
		min-height: 3rem;
		padding: 0.75rem 0.875rem;
		border: 1px solid var(--theme-control-line, var(--theme-text-muted));
		border-radius: var(--radius-xl);
		background: var(--theme-surface);
		color: var(--theme-text);
		font-size: 1rem;
		line-height: 1.4;
	}

	div > :global(textarea) {
		resize: vertical;
	}

	div > :global(.form-control:focus-visible) {
		outline: 3px solid var(--theme-focus);
	}
</style>

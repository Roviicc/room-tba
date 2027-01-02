<script lang="ts">
	import type { RemoteFormIssue } from '$app/server';

	const {
		issues
	}: {
		issues: RemoteFormIssue[] | undefined;
	} = $props();
</script>

{#each issues ?? [] as issue (issue.path)}
	<p role="alert">{issue.message}</p>
{/each}

<style>
	p {
		color: var(--theme-danger-text, var(--theme-accent-text));
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
	}
</style>

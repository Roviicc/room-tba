<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		illustration,
		heading,
		description,
		action
	}: {
		illustration: 'free-day' | 'no-classes' | 'offline';
		heading: string;
		description: string;
		action: Snippet;
	} = $props();
</script>

<section class="schedule-card flex flex-col items-center gap-4 px-5 py-6 text-center">
	<img src="/ui/{illustration}-light.svg" alt="" class="light" width="208" height="156" />
	<img src="/ui/{illustration}-dark.svg" alt="" class="dark" width="208" height="156" />
	<div>
		<h2 class="mb-1 text-xl font-semibold">{heading}</h2>
		<p class="text-(--schedule-muted)">{description}</p>
	</div>
	{@render action()}
</section>

<style>
	img {
		width: 13rem;
		height: 9.75rem;
		object-fit: cover;
	}
	.dark,
	:global(:root[data-theme='dark']) .light {
		display: none;
	}
	:global(:root[data-theme='dark']) .dark {
		display: block;
	}
</style>

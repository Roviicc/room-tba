<script lang="ts">
	import type { HTMLTextareaAttributes } from 'svelte/elements';

	const props: HTMLTextareaAttributes = $props();
</script>

<textarea rows="4" {...props} class="form-control"></textarea>

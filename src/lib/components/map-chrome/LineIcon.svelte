<script lang="ts">
	const { name, size = 20 }: { name: string; size?: number } = $props();
</script>

<span
	aria-hidden="true"
	style:width="{size}px"
	style:height="{size}px"
	style:mask="url(/ui/line/{name}.svg) center / contain no-repeat"
></span>

<style>
	span {
		flex: none;
		display: inline-block;
		background: currentColor;
	}
</style>

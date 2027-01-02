<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';

	/** A place in a sideways row: photo, name and one short fact. */
	type Props = {
		title: string;
		detail: string;
		image?: string | null;
		/** Shown while there is no photo. */
		icon: string;
		href: string;
	};

	let { title, detail, image, icon, href }: Props = $props();
	let broken = $state(false);
</script>

<li>
	<a {href}>
		<span class="photo">
			{#if image && !broken}
				<img src={image} alt="" loading="lazy" decoding="async" onerror={() => (broken = true)} />
			{:else}
				<DesignIcon name={icon} size={24} />
			{/if}
		</span>
		<span>
			<span class="title">{title}</span>
			<span class="detail">{detail}</span>
		</span>
	</a>
</li>

<style>
	li {
		flex: 0 0 9.25rem;
	}

	a {
		display: flex;
		flex-direction: column;
		gap: 0.375rem;
		width: 100%;
		border-radius: var(--radius-xl);
		text-align: left;
		cursor: pointer;
	}

	a:focus-visible {
		outline: 3px solid var(--theme-focus);
	}

	.photo {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 5.25rem;
		border-radius: var(--radius-xl);
		background: var(--theme-soft);
		color: var(--theme-text-muted);
		overflow: hidden;
	}

	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	a:hover .photo {
		box-shadow: inset 0 0 0 1px var(--theme-line-strong);
	}

	.title,
	.detail {
		display: block;
		font-weight: 600;
		line-height: 1.3;
	}

	.title {
		font-size: 0.875rem;
	}

	.detail {
		color: var(--theme-text-muted);
		font-size: 0.75rem;
	}

	@media (min-width: 64rem) {
		.photo {
			height: 5.75rem;
		}
	}
</style>

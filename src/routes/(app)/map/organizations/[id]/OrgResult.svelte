<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import EntityStreetAddress from '#lib/components/entity/EntityStreetAddress.svelte';
	import PlaceFooter from '#lib/components/place/PlaceFooter.svelte';
	import PlaceHeader from '#lib/components/place/PlaceHeader.svelte';
	import PlacePhotos from '#lib/components/place/PlacePhotos.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import {
		isStudentOrganization,
		orgCategoryLabel
	} from '#lib/constants/content/categories/org.js';
	import { getBuildingById } from '#lib/functions/buildings.remote.js';
	import type { getOrgById } from '#lib/functions/organizations.remote.js';
	import { getModalStore } from '#lib/utils/context.js';

	const { organization: org }: { organization: Awaited<ReturnType<typeof getOrgById>> } = $props();

	const modalStore = getModalStore();
	const host = $derived(org.buildingId ? await getBuildingById(String(org.buildingId)) : null);
	/** Its own pin, or the building it is in. */
	const at = $derived({ lat: org.lat ?? host?.lat ?? null, lon: org.lon ?? host?.lon ?? null });
	const label = $derived(orgCategoryLabel(org.category));
	const facts = $derived(
		[
			org.orgType && org.orgType !== label ? org.orgType : null,
			org.establishedYear ? `Est. ${org.establishedYear}` : null,
			org.memberCount ? `${org.memberCount} members` : null
		]
			.filter(Boolean)
			.join(', ') || null
	);
	/** The directory gives every listed org the same opening line. */
	const description = $derived(
		org.description?.startsWith('Recognized UPLB student organization') && org.bio
			? null
			: org.description
	);
	const edit = $derived({
		id: org.id,
		version: org.version,
		name: org.name,
		description: org.description ?? ''
	});
</script>

<PlaceHeader title={org.name} {label} {facts} {at} />

{#if org.bio}
	<section data-sheet-peek-end>
		<h3>About</h3>
		<p>{org.bio}</p>
	</section>
{/if}
{#if description && description !== org.bio}<p data-sheet-peek-end>{description}</p>{/if}
<PlacePhotos kind="organization" name={org.name} imageUrl={org.imageUrl} {...at} />
<ul>
	{#if host}
		<Row
			title={isStudentOrganization(org.category) ? 'Tambayan' : 'Where'}
			detail={host.buildingName}
		>
			{#snippet icon()}<DesignIcon name="pin" size={22} />{/snippet}
			{#snippet trailing()}
				<Button
					kind="soft"
					size="small"
					href={`/map/buildings/${host.id}`}
					aria-label={`Show ${host.buildingName}`}
				>
					Show
				</Button>
			{/snippet}
		</Row>
	{/if}
	{#each [{ title: 'Website', href: org.websiteLink }, { title: 'Facebook', href: org.facebookLink }].filter((link) => link.href) as link (link.title)}
		<Row title={link.title}>
			{#snippet icon()}<DesignIcon name="external" size={22} />{/snippet}
			{#snippet trailing()}
				<Button
					kind="soft"
					size="small"
					href={link.href ?? ''}
					target="_blank"
					aria-label={`Open ${org.name} ${link.title}`}
				>
					Open
				</Button>
			{/snippet}
		</Row>
	{:else}
		<Row title="Facebook or website" detail="Not listed yet">
			{#snippet icon()}<DesignIcon name="external" size={22} />{/snippet}
			{#snippet trailing()}
				<Button
					kind="soft"
					size="small"
					aria-label="Add a Facebook page or website"
					onclick={() => modalStore.openModal('modify-suggestion', edit)}
				>
					Add
				</Button>
			{/snippet}
		</Row>
	{/each}
	{#if org.email}
		<Row title={org.email} detail="Email">
			{#snippet icon()}<DesignIcon name="share" size={22} />{/snippet}
			{#snippet trailing()}
				<Button
					kind="soft"
					size="small"
					href={`mailto:${org.email}`}
					aria-label={`Email ${org.email}`}
				>
					Write
				</Button>
			{/snippet}
		</Row>
	{/if}
</ul>
{#if at.lat != null && at.lon != null}<EntityStreetAddress lat={at.lat} lon={at.lon} />{/if}
<PlaceFooter type="organization" name={org.name} {edit} updatedAt={org.updatedAt} {at} />

<style>
	h3 {
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.3;
	}

	p {
		line-height: 1.5;
	}
</style>

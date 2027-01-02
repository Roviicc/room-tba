<script lang="ts">
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import EntityStreetAddress from '#lib/components/entity/EntityStreetAddress.svelte';
	import Nearby from '#lib/components/place/Nearby.svelte';
	import PlaceFooter from '#lib/components/place/PlaceFooter.svelte';
	import PlaceHeader from '#lib/components/place/PlaceHeader.svelte';
	import PlacePhotos from '#lib/components/place/PlacePhotos.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Row from '#lib/components/ui/Row.svelte';
	import { CAMPUS_CURFEW } from '#lib/constants/content/campus-curfew.js';
	import type { getDormById } from '#lib/functions/dorms.remote.js';
	import { getKuboDormCta, kuboDormDirectory } from '#lib/utils/integrations/kubo/kubo-dorms.js';
	import { expandCampusAbbreviations } from '#lib/utils/place-facts.js';

	const { dorm }: { dorm: Awaited<ReturnType<typeof getDormById>> } = $props();

	const GENDERS: Record<string, string> = {
		male: 'Men only',
		female: 'Women only',
		coed: 'Co-ed'
	};
	const showShortName = $derived(
		dorm.shortName && dorm.shortName.toLowerCase() !== dorm.dormName.split(/\s+/)[0].toLowerCase()
	);
	const facts = $derived(
		[
			GENDERS[dorm.gender ?? ''],
			dorm.capacity ? `${dorm.capacity} beds` : null,
			// "~P1,250/night solo, inquire for monthly" keeps its first clause.
			dorm.priceRange?.split(' — ')[0]?.trim() || null
		]
			.filter(Boolean)
			.join(', ') || null
	);
	const kubo = $derived(getKuboDormCta($kuboDormDirectory, dorm.id, dorm.dormName));
	const amenities = $derived(dorm.amenities ?? []);
	const contactPhones = $derived(dorm.contactPhone ?? []);
	const hasContacts = $derived(
		Boolean(
			dorm.managingOffice ||
			dorm.contactEmail ||
			contactPhones.length > 0 ||
			amenities.length > 0 ||
			dorm.isUpManaged ||
			dorm.facebookLink ||
			dorm.priceRange
		)
	);
</script>

<PlaceHeader
	title={dorm.dormName}
	suffix={showShortName ? dorm.shortName : null}
	label={dorm.isUpManaged ? 'UP dorm' : 'Private dorm'}
	{facts}
	at={dorm}
	to={`dorm:${dorm.id}`}
>
	{#snippet pills()}
		{#if kubo}
			<a href={kubo.href} target="_blank" rel="noopener noreferrer" aria-label={kubo.ariaLabel}>
				<img src="/kubo-logo.png" alt="" width="18" height="18" />{kubo.label}
			</a>
		{/if}
	{/snippet}
</PlaceHeader>

<div data-sheet-peek-end>
	<PlacePhotos
		kind="dorm"
		name={dorm.dormName}
		imageUrl={dorm.imageUrl}
		lat={dorm.lat}
		lon={dorm.lon}
		showEmpty
	/>
</div>
{#if dorm.lat != null && dorm.lon != null}
	<EntityStreetAddress lat={dorm.lat} lon={dorm.lon} />
{/if}
{#if dorm.description}<p class="about">{expandCampusAbbreviations(dorm.description)}</p>{/if}
{#if dorm.isUpManaged}
	<section class="curfew" aria-labelledby="dorm-curfew-heading">
		<h3 id="dorm-curfew-heading">Curfew and permits</h3>
		<div>
			<strong>{CAMPUS_CURFEW.hours.replace('–', ' to ')}</strong>
			<p>No loitering on campus during these hours.</p>
		</div>
		<ul>
			<Row title="Back by 12 midnight" detail="You need a late permit">
				{#snippet icon()}<DesignIcon name="clock" size={22} />{/snippet}
			</Row>
			<Row title="Back after 12 midnight" detail="You need an overnight permit">
				{#snippet icon()}<DesignIcon name="clock" size={22} />{/snippet}
			</Row>
			<Row title="Leaving during curfew" detail="Only with an authorized guardian">
				{#snippet icon()}<DesignIcon name="info" size={22} />{/snippet}
			</Row>
		</ul>
		<Button kind="secondary" href="/wiki/campus-curfew">
			{#snippet icon()}<DesignIcon name="external" />{/snippet}
			Read the full policy
		</Button>
	</section>
{/if}
{#if hasContacts}<section class="curfew" aria-labelledby="dorm-contact-heading">
		<h3 id="dorm-contact-heading">Contact and details</h3>
		<ul>
			{#if dorm.managingOffice}
				<Row title={dorm.managingOffice} detail="Managing office">
					{#snippet icon()}<DesignIcon name="office" size={22} />{/snippet}
				</Row>
			{/if}
			{#each contactPhones as phone (phone)}
				<Row title={phone} detail="Phone">
					{#snippet icon()}<DesignIcon name="info" size={22} />{/snippet}
					{#snippet trailing()}
						<Button
							kind="soft"
							size="small"
							href={`tel:${phone.replace(/[^+\d]/g, '')}`}
							aria-label={`Call ${phone}`}
						>
							Call
						</Button>
					{/snippet}
				</Row>
			{/each}
			{#if dorm.contactEmail}
				<Row title={dorm.contactEmail} detail="Email">
					{#snippet icon()}<DesignIcon name="share" size={22} />{/snippet}
					{#snippet trailing()}
						<Button
							kind="soft"
							size="small"
							href={`mailto:${dorm.contactEmail}`}
							aria-label={`Email ${dorm.contactEmail}`}
						>
							Write
						</Button>
					{/snippet}
				</Row>
			{/if}
			{#if dorm.facebookLink}
				<Row title="Facebook page">
					{#snippet icon()}<DesignIcon name="external" size={22} />{/snippet}
					{#snippet trailing()}
						<Button
							kind="soft"
							size="small"
							href={dorm.facebookLink ?? ''}
							target="_blank"
							aria-label={`Open the ${dorm.dormName} Facebook page`}
						>
							Open
						</Button>
					{/snippet}
				</Row>
			{/if}
			{#if dorm.isUpManaged}
				<Row title="UPLB OSA website" detail="Applications and housing">
					{#snippet icon()}<DesignIcon name="external" size={22} />{/snippet}
					{#snippet trailing()}
						<Button
							kind="soft"
							size="small"
							href="https://uplbosa.org"
							target="_blank"
							aria-label="Open the UPLB OSA website"
						>
							Open
						</Button>
					{/snippet}
				</Row>
			{:else if dorm.priceRange}
				<Row title={dorm.priceRange} detail="Check the price with the owner">
					{#snippet icon()}<DesignIcon name="info" size={22} />{/snippet}
				</Row>
			{/if}
			{#if amenities.length > 0}
				<Row title={amenities.join(', ')} detail="What it has">
					{#snippet icon()}<DesignIcon name="check" size={22} />{/snippet}
				</Row>
			{/if}
		</ul>
	</section>{/if}
{#if dorm.lat != null && dorm.lon != null}
	<Nearby at={{ lat: dorm.lat, lon: dorm.lon }} self={`/map/dorms/${dorm.id}`} />
{/if}
<PlaceFooter
	type="dorm"
	name={dorm.dormName}
	edit={{
		id: dorm.id,
		version: dorm.version,
		dormName: dorm.dormName,
		description: dorm.description ?? ''
	}}
	updatedAt={dorm.updatedAt}
	at={dorm}
/>

<style>
	.curfew {
		display: grid;
		gap: 0.75rem;
	}

	.curfew h3 {
		font-weight: 600;
		line-height: 1.3;
	}

	.curfew div {
		padding: 0.625rem 0.75rem;
		border-radius: var(--radius-xl);
		background: var(--theme-soft);
	}

	.curfew strong {
		font-size: 1.25rem;
		font-weight: 700;
		line-height: 1.25;
	}

	.curfew p {
		font-size: 0.875rem;
		line-height: 1.4;
	}

	.about {
		line-height: 1.5;
	}
</style>

<script lang="ts">
	import { onMount } from 'svelte';
	import DesignIcon from '#lib/components/DesignIcon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import { getWalkingRoute } from '#lib/functions/directions.remote.js';
	import { getRoomIdByCode } from '#lib/functions/rooms.remote.js';
	import { getPlannerStore, getTermStore, getUserLocation } from '#lib/utils/context.js';
	import { dayRouteHref } from '#lib/utils/planner/class-route.js';
	import { formatDuration } from '#lib/utils/campus/campus-route.js';
	import { buildAgenda, findNextClass, manilaMinutes } from '#lib/utils/planner/today-agenda.js';

	const plannerStore = getPlannerStore();
	const termStore = getTermStore();
	const userLocation = getUserLocation();

	let now = $state(new Date());
	onMount(() => {
		const timer = setInterval(() => (now = new Date()), 30000);
		return () => clearInterval(timer);
	});
	const next = $derived(
		findNextClass(plannerStore.activePlan?.sections ?? [], termStore.activeTerm, now)
	);
	const today = $derived(
		buildAgenda(plannerStore.activePlan?.sections ?? [], { now, days: 1 })[0]?.entries ?? []
	);
	const startsIn = $derived.by(() => {
		const minutes = next ? next.startMin - manilaMinutes(now) : 0;
		return minutes === 0 ? 'Now' : `In ${formatDuration(minutes * 60)}`;
	});

	/** Only with a location already on hand: this card never asks for one. */
	async function walk(roomId: number) {
		const at = userLocation.coords;
		if (!at) return null;
		const round = (n: number) => Math.round(n * 1e4) / 1e4;
		const { plan } = await getWalkingRoute({
			from: { lat: round(at[1]), lon: round(at[0]) },
			to: { type: 'room', id: roomId }
		});
		return plan.status === 'ok' ? plan.route.seconds : null;
	}
</script>

{#snippet card(roomId: number | null, seconds: number | null, route: string | null)}
	{#if next}
		<Card class="next-class" aria-label="Next class">
			<p class="when">
				<span class="starts">{startsIn}</span>
				Next class, {next.timeLabel.split(' – ')[0]}
			</p>
			<div>
				<h2>{next.courseCode} {next.type} {next.section}</h2>
				<p class="place">
					{next.roomCode ?? 'Room TBA'}{seconds === null ? '' : `, ${formatDuration(seconds)} walk`}
				</p>
			</div>
			<div class="actions">
				{#if roomId}
					<div class="main">
						<Button
							href={`/map/directions?to=room:${roomId}&name=${encodeURIComponent(next.roomCode ?? '')}`}
							aria-label={`Get directions to ${next.roomCode}`}
						>
							{#snippet icon()}<DesignIcon name="directions" />{/snippet}
							Directions
						</Button>
					</div>
				{/if}
				{#if route}
					<Button kind="secondary" href={route} aria-label="Show today’s class route">
						{#snippet icon()}<DesignIcon name="route" />{/snippet}
						Route
					</Button>
				{/if}
			</div>
		</Card>
	{/if}
{/snippet}

{#if next}
	<svelte:boundary>
		{#snippet pending()}{@render card(null, null, null)}{/snippet}
		{#snippet failed()}{@render card(null, null, null)}{/snippet}
		{@const roomId = next.roomCode ? await getRoomIdByCode(next.roomCode) : null}
		{@render card(roomId, roomId ? await walk(roomId) : null, await dayRouteHref(today))}
	</svelte:boundary>
{/if}

<style>
	.when {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 0.5rem;
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	.starts {
		padding: 0.25rem 0.625rem;
		border-radius: 0.5rem;
		background: var(--theme-accent-soft);
		color: var(--theme-accent-text);
		font-weight: 600;
		line-height: 1.3;
	}

	h2 {
		font-size: 1.25rem;
		font-weight: 700;
		line-height: 1.25;
	}

	.place {
		margin-top: 0.125rem;
		color: var(--theme-text-muted);
		line-height: 1.4;
	}

	.actions {
		display: flex;
		gap: 0.5rem;
	}

	.main {
		display: grid;
		flex: 1;
	}

	@media (min-width: 64rem) {
		h2 {
			font-size: 1.625rem;
			line-height: 1.2;
		}
	}
</style>

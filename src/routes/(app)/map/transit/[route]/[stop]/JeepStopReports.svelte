<script lang="ts">
	import { onMount } from 'svelte';
	import { online } from 'svelte/reactivity/window';
	import Button from '#lib/components/ui/Button.svelte';
	import Notice from '#lib/components/ui/Notice.svelte';
	import { getStopPeaks, getStopReports, reportJeep } from '#lib/functions/transit.remote.js';
	import { getUserLocation } from '#lib/utils/context.js';
	import {
		CROWDING_ESTIMATE_NOTE,
		CROWDING_REPORTS_NOTE,
		crowdingHint
	} from '#lib/utils/transit/transit-crowding.js';
	import { type RouteAtStop, routeDirections } from '#lib/utils/transit/transit-direction.js';
	import {
		type JeepReport,
		type ReportDirection,
		REPORT_COOLDOWN_MS,
		frequencyText,
		lastReportText,
		NO_RECENT_REPORTS,
		recentFullReports,
		reportTimesFor,
		summarizeReports,
		transitStopKey
	} from '#lib/utils/transit/transit-reports.js';
	import { routeDisplay } from '#lib/utils/transit/transit-display.js';
	import RouteBadge from '../../RouteBadge.svelte';

	const { entries }: { entries: RouteAtStop[] } = $props();

	const userLocation = getUserLocation();
	const DEVICE_KEY = 'room-tba:transit-device-id';

	type Row = {
		key: string;
		routeId: string;
		name: string;
		route: RouteAtStop['route'];
		stopKey: string;
		direction: ReportDirection | null;
		directionLabel: string | null;
	};

	// A two-way route gets a row per direction, since those are different jeeps.
	const rows = $derived(
		entries.flatMap((entry): Row[] => {
			const stop = entry.route.stops[entry.stopIndex];
			if (!stop) return [];
			const base = {
				routeId: entry.route.id,
				name: routeDisplay(entry.route).title,
				route: entry.route,
				stopKey: transitStopKey(stop)
			};
			const directions = routeDirections(entry.route.id);
			if (!directions)
				return [{ ...base, key: base.routeId, direction: null, directionLabel: null }];
			return (['forward', 'reverse'] as const).map((direction) => ({
				...base,
				key: `${base.routeId}:${direction}`,
				direction,
				directionLabel: directions[direction].label
			}));
		})
	);
	const stopKeys = $derived([...new Set(rows.map((row) => row.stopKey))]);

	let now = $state(Date.now());
	let sent = $state<Record<string, { at: number; full: boolean }>>({});
	let pending = $state<string | null>(null);
	let message = $state<{ key: string; text: string; error: boolean } | null>(null);

	onMount(() => {
		const tick = setInterval(() => (now = Date.now()), 30_000);
		const poll = setInterval(() => void getStopReports(stopKeys).refresh(), 60_000);
		return () => {
			clearInterval(tick);
			clearInterval(poll);
		};
	});

	function deviceId(): string {
		try {
			const stored = localStorage.getItem(DEVICE_KEY);
			if (stored) return stored;
			const id = crypto.randomUUID();
			localStorage.setItem(DEVICE_KEY, id);
			return id;
		} catch {
			return crypto.randomUUID();
		}
	}

	function statusFor(row: Row, reports: JeepReport[], clock: number) {
		const summary = summarizeReports(
			reportTimesFor(reports, row.routeId, row.stopKey, row.direction),
			clock
		);
		const full = reports.some(
			(r) =>
				r.full &&
				r.routeId === row.routeId &&
				r.stopKey === row.stopKey &&
				(r.direction ?? null) === row.direction &&
				Date.parse(r.at) === summary.lastAt
		);
		return [`${lastReportText(summary, clock)}${full ? ', full' : ''}`, frequencyText(summary)]
			.filter(Boolean)
			.join('\n');
	}

	function coolingDown(row: Row, full: boolean) {
		const tap = sent[row.key];
		if (!tap || now - tap.at >= REPORT_COOLDOWN_MS) return false;
		return full ? tap.full : true;
	}

	async function report(row: Row, full: boolean) {
		pending = `${row.key}:${full}`;
		message = null;
		const coords = userLocation.coords;
		const result = await reportJeep({
			routeId: row.routeId,
			stopKey: row.stopKey,
			direction: row.direction,
			full,
			deviceId: deviceId(),
			...(coords ? { lon: coords[0], lat: coords[1] } : {})
		}).catch(() => ({ ok: false, error: 'You seem to be offline. Try again.' }));
		pending = null;
		if (!result.ok) {
			message = { key: row.key, text: result.error ?? "Couldn't send the report.", error: true };
			return;
		}
		const previous = sent[row.key];
		const fresh = !previous || Date.now() - previous.at >= REPORT_COOLDOWN_MS;
		now = Date.now();
		sent[row.key] = { at: fresh ? now : previous.at, full: full || (!fresh && previous.full) };
		message = {
			key: row.key,
			text: full ? 'Thanks, marked as full.' : 'Thanks, we got your report.',
			error: false
		};
		void getStopReports(stopKeys).refresh();
	}
</script>

{#snippet jeep(row: Row, status: string | null)}
	{@const label = row.directionLabel ? `${row.name} (${row.directionLabel})` : row.name}
	<li>
		<RouteBadge route={row.route} />
		<div>
			<a
				href={`/map/transit/${encodeURIComponent(row.routeId)}${row.direction === 'reverse' ? '?dir=reverse' : ''}`}
			>
				{row.directionLabel ?? row.name}
			</a>
			{#if message?.key === row.key}
				<p class:error={message.error} role={message.error ? 'alert' : 'status'}>{message.text}</p>
			{:else if status}
				<p>{status}</p>
			{/if}
		</div>
		{#if online.current !== false}
			{#if !coolingDown(row, false)}
				<Button
					kind="soft"
					size="small"
					aria-label={`Jeep is here: ${label}`}
					disabled={pending !== null}
					onclick={() => report(row, false)}
				>
					Jeep is here
				</Button>
			{:else if !coolingDown(row, true)}
				<!-- One tap first; only then ask the follow-up. -->
				<Button
					kind="soft"
					size="small"
					aria-label={`It was full: ${label}`}
					disabled={pending !== null}
					onclick={() => report(row, true)}
				>
					It was full
				</Button>
			{/if}
		{/if}
	</li>
{/snippet}

{#snippet list(data: { reports: JeepReport[]; now: number } | null)}
	{@const statuses = rows.map((row) => data && statusFor(row, data.reports, data.now))}
	<ul aria-label="Jeeps at this stop">
		{#each rows as row, i (row.key)}{@render jeep(row, statuses[i])}{/each}
	</ul>
	{#if online.current !== false}
		<p>
			{statuses.some((status) => status && !status.startsWith(NO_RECENT_REPORTS))
				? 'Reported by riders. This isn’t live tracking.'
				: 'See one pass? Tap it so the next rider knows.'}
		</p>
	{/if}
{/snippet}

{#if rows.length > 0}
	{#if online.current === false}
		<Notice
			icon="offline"
			title="You’re offline, so no rider reports"
			detail="You can still see routes and stops."
		/>
	{:else}
		<svelte:boundary>
			{#snippet pending()}{/snippet}
			{#snippet failed()}{/snippet}
			{@const data = await getStopReports(stopKeys)}
			{@const peaks = await getStopPeaks(stopKeys[0])}
			{@const hint = crowdingHint({
				now: data.now,
				peaks: peaks.peaks,
				termWindow: peaks.termWindow,
				fullReports: recentFullReports(data.reports, data.now)
			})}
			{#if hint}
				<Notice
					icon="you-line"
					warn
					title={hint.text}
					detail={hint.source === 'reports' ? CROWDING_REPORTS_NOTE : CROWDING_ESTIMATE_NOTE}
				/>
			{/if}
		</svelte:boundary>
	{/if}
	<svelte:boundary>
		{#snippet pending()}{@render list(null)}{/snippet}
		{#snippet failed()}{@render list(null)}{/snippet}
		{@render list(await getStopReports(stopKeys))}
	</svelte:boundary>
{/if}

<style>
	li {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 3.75rem;
		padding-block: 0.5rem;
		box-sizing: border-box;
	}

	li:not(:last-child) {
		border-bottom: 1px solid var(--theme-line);
	}

	div {
		flex: 1;
		min-width: 0;
	}

	a {
		font-weight: 600;
		line-height: 1.3;
	}

	a:hover {
		text-decoration: underline;
	}

	a:focus-visible {
		outline: 3px solid var(--theme-focus);
	}

	p {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
		white-space: pre-line;
	}

	.error {
		color: var(--theme-accent-text);
	}
</style>

<script lang="ts">
	import LineIcon from '#lib/components/map-chrome/LineIcon.svelte';
	import { browser } from '$app/env';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { createGroup, joinGroup } from '#lib/functions/planner-groups.remote.js';
	import { getFriendsStore, getPlannerStore } from '#lib/utils/context.js';

	type Props = { termId: number; code?: string; groupName?: string; onDone?: () => void };
	const { termId, code, groupName: joiningName = '', onDone }: Props = $props();

	const plannerStore = getPlannerStore();
	const friends = getFriendsStore();
	if (browser) plannerStore.init();
	const remote = $derived(code ? joinGroup : createGroup);
	const fields = $derived(remote.fields);

	const plans = $derived(plannerStore.plans.filter((p) => p.termId === termId));
	const token = friends.newToken();
	let planId = $state('');
	let name = $state(plannerStore.myName);
	let groupName = $state('');
	let visibility = $state<'busy' | 'classes'>('busy');
	let error = $state('');

	const plan = $derived(
		plans.find((p) => p.id === planId) ??
			(plannerStore.activePlan?.termId === termId ? plannerStore.activePlan : undefined) ??
			plans.find((p) => p.sections.length > 0) ??
			plans[0]
	);
	const refs = $derived(
		JSON.stringify((plan?.sections ?? []).map((s) => [s.courseCode, s.section, s.type]))
	);
	const planLabel = (p: (typeof plans)[number]) =>
		`Plan ${p.label}, ${p.sections.length} ${p.sections.length === 1 ? 'class' : 'classes'}`;
</script>

<form
	class="flex flex-col gap-4"
	{...remote.enhance(async ({ submit }) => {
		error = '';
		if (!name.trim() || (!code && !groupName.trim())) {
			error = !name.trim() ? 'Enter your name.' : 'Enter a group name.';
			return;
		}
		try {
			await submit();
			const result = remote.result;
			if (!result) {
				error = remote.fields.allIssues()?.[0]?.message ?? 'Check your details and try again.';
				return;
			}
			const membership = {
				code: result.code,
				groupName: code ? joiningName : groupName.trim(),
				token,
				termId,
				name: name.trim(),
				planId: plan?.id ?? '',
				showClasses: visibility === 'classes'
			};
			friends.add(membership);
			friends.markSent(membership);
			plannerStore.setMyName(name);
			if (onDone) onDone();
			else await goto(resolve(`map/planner/friends/${result.code}`));
		} catch (e) {
			const http = e as { status?: number; message?: string; body?: { message?: string } };
			error =
				http.body?.message ??
				(http.status ? http.message : undefined) ??
				"Couldn't save. Check your connection and try again.";
		}
	})}
>
	{#if code}<input {...joinGroup.fields.code.as('hidden', code)} />{/if}
	<input {...fields.token.as('hidden', token)} />
	<input {...fields.refs.as('hidden', refs)} />

	{#if !code}
		<input {...createGroup.fields.termId.as('number', termId)} type="hidden" />
		<label class="flex flex-col gap-1 text-sm font-semibold text-ink">
			Group name
			<input
				{...createGroup.fields.groupName.as('text')}
				bind:value={groupName}
				class="group-field"
				placeholder="CMSC 21 group"
				maxlength="40"
				required
			/>
		</label>
	{/if}

	<label class="flex flex-col gap-1 text-sm font-semibold text-ink">
		Your name
		<input
			{...fields.name.as('text')}
			bind:value={name}
			class="group-field"
			autocomplete="given-name"
			maxlength="30"
			required
		/>
	</label>

	{#if plans.length > 1}
		<label class="flex flex-col gap-1 text-sm font-semibold text-ink">
			Share which plan
			<span class="plan-choice"
				><select
					class="group-field"
					value={plan?.id}
					onchange={(e) => (planId = e.currentTarget.value)}
				>
					{#each plans as p (p.id)}<option value={p.id}>{planLabel(p)}</option>{/each}
				</select><LineIcon name="ChevronDown" size={18} /></span
			>
		</label>
	{:else if plan && plan.sections.length === 0}
		<p class="text-sm text-muted">
			Your plan is empty. Add classes in the planner and they show up here.
		</p>
	{/if}

	<fieldset>
		<legend class="mb-2 text-sm font-semibold text-ink">What friends see</legend>
		<div class="visibility">
			{#each [{ value: 'busy', title: 'Only when I am busy', hint: 'No class names or rooms' }, { value: 'classes', title: 'My classes too', hint: 'Course, section and room' }] as option (option.value)}
				<label class="radio">
					<input
						{...fields.visibility.as('radio', option.value)}
						class="h-6 w-6"
						checked={visibility === option.value}
						onchange={() => (visibility = option.value as 'busy' | 'classes')}
					/>
					<span class="flex flex-col">
						<span class="text-base text-ink">{option.title}</span>
						<span class="text-sm text-muted">{option.hint}</span>
					</span>
				</label>
			{/each}
		</div>
	</fieldset>

	<p class="text-sm text-muted">
		{code ? '' : 'Friends join with a link. Nobody needs an account. '}Anyone with the link can see
		what you share.
	</p>
	{#if error}<p class="error" role="alert">{error}</p>{/if}

	<button type="submit" class="group-action primary" disabled={!!remote.pending}>
		{remote.pending ? 'Saving…' : error ? 'Try again' : code ? 'Join group' : 'Start group'}
	</button>
</form>

<style>
	.visibility {
		background: var(--color-page);
		padding: 0 12px;
		border-radius: 16px;
	}
	.radio {
		display: flex;
		gap: 12px;
		align-items: flex-start;
		padding: 10px 0;
		min-height: 64px;
	}
	.radio + .radio {
		border-top: 1px solid var(--color-border);
	}
	.radio input {
		appearance: none;
		border-radius: 50%;
		flex-shrink: 0;
		border: 1px solid var(--group-field);
		background: var(--group-surface);
	}
	.radio input:checked {
		border: 8px solid var(--group-fill);
		background: white;
	}
	@media (forced-colors: active) {
		.radio input {
			appearance: auto;
		}
	}
	.error {
		padding: 10px 12px;
		border-radius: 12px;
		background: var(--group-selected);
		color: var(--color-bad);
	}
	.plan-choice {
		display: flex;
		align-items: center;
		position: relative;
	}
	.plan-choice select {
		appearance: none;
		padding-right: 40px;
		text-overflow: ellipsis;
	}
	.plan-choice :global(span) {
		position: absolute;
		right: 14px;
		pointer-events: none;
		color: var(--color-muted);
	}
</style>

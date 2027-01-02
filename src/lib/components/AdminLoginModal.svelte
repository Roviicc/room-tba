<script lang="ts">
	import { fade, fly } from 'svelte/transition';
	import Button from '#lib/components/ui/Button.svelte';
	import PanelHeader from '#lib/components/ui/PanelHeader.svelte';
	import { modalContentDismiss, modalContentReveal, overlayFade } from '#lib/utils/motion.js';
	import { trapFocus } from '#lib/utils/focus-trap.js';
	import EntityEditorFormField from '#lib/components/editor/EntityEditorFormField.svelte';
	import EntityEditorSubmitButton from '#lib/components/editor/EntityEditorSubmitButton.svelte';
	import EntityEditorMessage from '#lib/components/editor/EntityEditorMessage.svelte';
	import CommunityBrandIcon from '#lib/components/community/CommunityBrandIcon.svelte';
	import TurnstileWidget from '#lib/components/TurnstileWidget.svelte';
	import { MESSENGER_MAINTAIN_TARGET } from '#lib/constants/content/links/community.js';
	import './editor/entity-editor.css';
	import { MediaQuery } from 'svelte/reactivity';

	import { isSupabaseConfigured } from '#lib/supabase/env.js';
	import {
		getTurnstileSiteKey,
		isTurnstileWidgetConfigured
	} from '#lib/utils/turnstile/turnstile-client.js';
	import { MIN_CONTRIBUTOR_PASSWORD_LENGTH } from '#lib/auth/contributor-signup.js';
	import { getAdminAuthStore, getToast } from '#lib/utils/context.js';

	const adminAuthStore = getAdminAuthStore();
	const toastStore = getToast();

	const reducedMotion = new MediaQuery('(prefers-reduced-motion: reduce)');
	const loginErrorId = 'admin-login-error';
	const googleEnabled = isSupabaseConfigured();
	const turnstileEnabled = isTurnstileWidgetConfigured();
	const turnstileSiteKey = turnstileEnabled ? getTurnstileSiteKey() : '';

	const OAUTH_ERROR_MESSAGES: Record<string, string> = {
		missing_code: 'Google sign-in was cancelled or incomplete. Try again.',
		oauth_failed: 'Google sign-in failed. Try again.',
		account_unavailable: "This Google account can't be used to sign in. Contact the maintainers."
	};

	type Mode = 'signin' | 'signup';

	let loginFrameEl = $state<HTMLDivElement | null>(null);
	let mode = $state<Mode>(adminAuthStore.loginInitialMode);
	let username = $state('');
	let password = $state('');
	let confirmPassword = $state('');
	let signupEmail = $state('');
	let error: string | null = $state(
		adminAuthStore.oauthError
			? (OAUTH_ERROR_MESSAGES[adminAuthStore.oauthError] ?? 'Google sign-in failed. Try again.')
			: null
	);
	let googleLoading = $state(false);
	let turnstileToken = $state<string | null>(null);
	/** Bump to remount Turnstile after a failed siteverify (token is single-use). */
	let turnstileMountKey = $state(0);

	function refreshTurnstile() {
		turnstileToken = null;
		turnstileMountKey += 1;
	}

	let showForgotPassword = $state(false);
	const isSignup = $derived(mode === 'signup');
	const title = $derived(
		showForgotPassword ? 'Reset password' : isSignup ? 'Create an account' : 'Sign in'
	);

	function switchMode(next: Mode) {
		mode = next;
		error = null;
		password = '';
		confirmPassword = '';
		if (next === 'signup') username = '';
	}

	let forgotLoginDraft = $state('');
	let forgotPasswordSending = $state(false);
	let forgotPasswordSent = $state(false);
	let forgotPasswordError = $state<string | null>(null);

	async function sendForgotPassword() {
		forgotPasswordSending = true;
		forgotPasswordError = null;
		try {
			const res = await fetch('/api/account/request-password-reset', {
				method: 'POST',
				credentials: 'same-origin',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ login: forgotLoginDraft })
			});
			if (!res.ok && res.status === 429) {
				const data = await res.json().catch(() => ({}) as { error?: string });
				forgotPasswordError = data.error ?? 'Too many attempts. Wait a bit and try again.';
				return;
			}
			// Always show success — the endpoint never reveals whether the
			// account exists, so neither should the UI.
			forgotPasswordSent = true;
		} catch {
			forgotPasswordError = 'Network error. Try again.';
		} finally {
			forgotPasswordSending = false;
		}
	}

	async function signInWithGoogle() {
		error = null;
		adminAuthStore.oauthError = null;
		googleLoading = true;
		const err = await adminAuthStore.loginWithGoogle();
		if (err) {
			error = err;
			googleLoading = false;
		}
		// On success the browser navigates away to Google.
	}

	async function submit(e: Event) {
		e.preventDefault();
		if (turnstileEnabled && !turnstileToken) {
			error = 'Complete the verification check, then try again.';
			return;
		}
		error = null;

		if (isSignup) {
			if (password !== confirmPassword) {
				error = "Passwords don't match.";
				return;
			}
			const err = await adminAuthStore.signup({
				username,
				password,
				email: signupEmail,
				turnstileToken
			});
			if (err) {
				error = err;
				refreshTurnstile();
				return;
			}
			password = '';
			confirmPassword = '';
			const label = adminAuthStore.displayName ?? adminAuthStore.username ?? 'contributor';
			toastStore.show(`Signed in as ${label}.`, 'success');
			return;
		}

		const err = await adminAuthStore.login(username, password, turnstileToken);
		if (err) {
			error = err;
			refreshTurnstile();
			return;
		}
		password = '';
		const label = adminAuthStore.displayName ?? adminAuthStore.username ?? 'contributor';
		toastStore.show(`Logged in as ${label}.`, 'success');
	}

	function close() {
		adminAuthStore.closeLogin();
		error = null;
		password = '';
		confirmPassword = '';
		signupEmail = '';
		mode = 'signin';
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') close();
	}

	$effect(() => {
		if (!loginFrameEl) return;
		return trapFocus(loginFrameEl, { onEscape: close });
	});
</script>

<svelte:window onkeydown={handleKeydown} />

<div
	class="login-overlay fixed inset-0 z-[var(--z-login-modal,200)] flex items-center justify-center p-4"
	transition:fade={overlayFade(reducedMotion.current)}
>
	<div
		bind:this={loginFrameEl}
		class="login-frame max-h-full w-[min(24rem,100%)] overflow-y-auto rounded-2xl"
		role="dialog"
		aria-modal="true"
		aria-labelledby="admin-login-title"
		in:fly={modalContentReveal(reducedMotion.current)}
		out:fly={modalContentDismiss(reducedMotion.current)}
	>
		<header>
			<PanelHeader titleId="admin-login-title" {title} onclose={close} />
		</header>
		<form class="login-body entity-editor-form" onsubmit={submit}>
			{#if googleEnabled && !showForgotPassword}
				<button
					type="button"
					class="google-login-btn"
					onclick={signInWithGoogle}
					disabled={googleLoading || adminAuthStore.loading}
				>
					<svg viewBox="0 0 48 48" width="16" height="16" aria-hidden="true">
						<path
							fill="#EA4335"
							d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
						/>
						<path
							fill="#4285F4"
							d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
						/>
						<path
							fill="#FBBC05"
							d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
						/>
						<path
							fill="#34A853"
							d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
						/>
					</svg>
					{googleLoading ? 'Redirecting…' : 'Continue with Google'}
				</button>
				<div class="login-divider" aria-hidden="true">or</div>
			{/if}
			{#if !showForgotPassword}
				{#if isSignup}
					<p class="login-lead">
						It’s free, and your approved edits are credited to your username.
					</p>
				{/if}
				<EntityEditorFormField
					label={isSignup ? 'Username' : 'Username or email'}
					inputId="admin-login-username"
				>
					{#snippet control()}
						<input
							id="admin-login-username"
							type="text"
							autocomplete="username"
							autocapitalize="none"
							spellcheck="false"
							bind:value={username}
							required
						/>
					{/snippet}
				</EntityEditorFormField>
				<EntityEditorFormField label="Password" inputId="admin-login-password">
					{#snippet control()}
						<input
							id="admin-login-password"
							type="password"
							autocomplete={isSignup ? 'new-password' : 'current-password'}
							minlength={isSignup ? MIN_CONTRIBUTOR_PASSWORD_LENGTH : undefined}
							bind:value={password}
							required
							aria-invalid={error ? true : undefined}
							aria-describedby={error ? loginErrorId : undefined}
						/>
					{/snippet}
				</EntityEditorFormField>
				{#if isSignup}
					<EntityEditorFormField label="Confirm password" inputId="admin-signup-confirm">
						{#snippet control()}
							<input
								id="admin-signup-confirm"
								type="password"
								autocomplete="new-password"
								minlength={MIN_CONTRIBUTOR_PASSWORD_LENGTH}
								bind:value={confirmPassword}
								required
							/>
						{/snippet}
					</EntityEditorFormField>
					<EntityEditorFormField label="Email (optional)" inputId="admin-signup-email">
						{#snippet control()}
							<input
								id="admin-signup-email"
								type="email"
								autocomplete="email"
								autocapitalize="none"
								spellcheck="false"
								bind:value={signupEmail}
							/>
						{/snippet}
					</EntityEditorFormField>
				{/if}
			{/if}
			{#if turnstileEnabled && !showForgotPassword}
				{#key turnstileMountKey}
					<TurnstileWidget siteKey={turnstileSiteKey} bind:token={turnstileToken} />
				{/key}
			{/if}
			{#if error}
				<EntityEditorMessage variant="error" message={error} id={loginErrorId} />
			{/if}
			{#if !showForgotPassword}
				<EntityEditorSubmitButton
					type="submit"
					label={isSignup ? 'Create account' : 'Sign in'}
					savingLabel={isSignup ? 'Creating account…' : 'Signing in…'}
					saving={adminAuthStore.loading}
					disabled={turnstileEnabled && !turnstileToken}
				/>
				<div class="login-pair">
					{#if isSignup}
						<Button kind="secondary" onclick={() => switchMode('signin')}>I have an account</Button>
					{:else}
						<Button kind="secondary" onclick={() => switchMode('signup')}>Create account</Button>
						<Button kind="secondary" onclick={() => (showForgotPassword = true)}>
							Forgot password
						</Button>
					{/if}
				</div>
			{/if}
			{#if showForgotPassword}
				<div class="flex flex-col gap-2">
					{#if forgotPasswordSent}
						<EntityEditorMessage
							variant="success"
							message="If that account exists, check its email for a reset link."
						/>
						<button
							type="button"
							class="forgot-password-link cursor-pointer self-start border-none p-0 text-[0.75rem] font-semibold underline underline-offset-2"
							onclick={() => {
								showForgotPassword = false;
								forgotPasswordSent = false;
								forgotLoginDraft = '';
							}}
						>
							Back to sign in
						</button>
					{:else}
						<EntityEditorFormField label="Username or email" inputId="forgot-password-login">
							{#snippet control()}
								<input
									id="forgot-password-login"
									type="text"
									autocomplete="username"
									bind:value={forgotLoginDraft}
									disabled={forgotPasswordSending}
								/>
							{/snippet}
						</EntityEditorFormField>
						{#if forgotPasswordError}
							<EntityEditorMessage variant="error" message={forgotPasswordError} />
						{/if}
						<div class="flex flex-wrap items-center gap-3">
							<EntityEditorSubmitButton
								label="Send reset link"
								savingLabel="Sending…"
								saving={forgotPasswordSending}
								disabled={!forgotLoginDraft.trim()}
								onclick={sendForgotPassword}
							/>
							<button
								type="button"
								class="forgot-password-link cursor-pointer self-start border-none p-0 text-[0.75rem] font-semibold underline underline-offset-2"
								onclick={() => (showForgotPassword = false)}
							>
								Cancel
							</button>
						</div>
					{/if}
				</div>
			{/if}
		</form>
		<p class="login-footer px-5 pt-3 pb-4 text-center">
			Need editor access?
			<a
				href={MESSENGER_MAINTAIN_TARGET}
				target="_blank"
				rel="noopener noreferrer external"
				class="login-footer-link ml-1 inline-flex items-center gap-1.5 font-semibold no-underline [&:focus-visible]:underline [&:focus-visible]:underline-offset-2 [&:hover]:underline [&:hover]:underline-offset-2"
			>
				<CommunityBrandIcon brand="messenger" size={14} />
				Message maintainers
			</a>
		</p>
	</div>
</div>

<style>
	.login-overlay {
		background-color: rgb(13 10 9 / 0.5);
	}

	.login-frame {
		background: var(--theme-surface);
		box-shadow: var(--shadow-panel);
		color: var(--theme-text);
	}

	header {
		padding: 1.25rem 1.25rem 0;
	}

	.login-body {
		display: grid;
		gap: 0.75rem;
		padding: 1rem 1.25rem;
	}

	.login-body :global(.entity-editor-submit) {
		width: 100%;
		min-height: 3rem;
		border-radius: var(--radius-xl);
		font-size: 1rem;
	}

	.login-body :global(input) {
		box-sizing: border-box;
		width: 100%;
		min-height: 3rem;
		padding: 0.75rem 0.875rem;
		border: 1px solid var(--theme-control-line, var(--theme-text-muted));
		border-radius: var(--radius-xl);
		background: var(--theme-surface);
		color: var(--theme-text);
		font-size: 1rem;
	}

	.login-body :global(input:focus-visible),
	.google-login-btn:focus-visible {
		outline: 3px solid var(--theme-focus);
	}

	.login-lead,
	.login-footer {
		color: var(--theme-text-muted);
		font-size: 0.875rem;
		line-height: 1.4;
	}

	.login-pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
		gap: 0.5rem;
	}

	.login-footer {
		border-top: 1px solid var(--theme-line);
	}

	.login-footer-link,
	.forgot-password-link {
		color: var(--theme-accent-text);
	}

	.login-divider {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		color: var(--theme-text-muted);
		font-size: 0.75rem;
	}

	.login-divider::before,
	.login-divider::after {
		content: '';
		flex: 1;
		border-top: 1px solid var(--theme-line);
	}

	.google-login-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		min-height: 3rem;
		border: 1px solid var(--theme-line-strong);
		border-radius: var(--radius-xl);
		font-weight: 600;
		cursor: pointer;
	}

	.google-login-btn:hover:not(:disabled) {
		background: var(--theme-soft);
	}

	.google-login-btn:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}
</style>

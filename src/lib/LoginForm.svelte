<script lang="ts">
	import { loginLinkFailed, supabase } from './supabase.ts';

	let email = $state('');
	let code = $state('');
	let status = $state<'idle' | 'sending' | 'sent' | 'checking'>('idle');
	let errorMessage = $state(
		loginLinkFailed ? 'That login link has expired or was already used. Please get a new one.' : ''
	);

	async function sendLink(event: SubmitEvent) {
		event.preventDefault();
		status = 'sending';
		errorMessage = '';

		const { error } = await supabase.auth.signInWithOtp({
			email: email.trim().toLowerCase(),
			options: { emailRedirectTo: `${location.origin}/` }
		});

		if (error) {
			console.error(error);
			status = 'idle';
			// "not on the family list" is the message set in supabase/04_block_strangers.sql.
			if (error.message.includes('not on the family list')) {
				errorMessage = 'This email isn’t on the family list. Try another one, or ask the person who runs this map to add you.';
			} else if (error.status === 429) {
				errorMessage = 'Too many login emails were requested. Please wait a while, then try again.';
			} else {
				errorMessage = 'We couldn’t send the email. Check the address and try again.';
			}
			return;
		}
		code = '';
		status = 'sent';
	}

	// Typing the code from the email does the same thing as opening the link.
	async function checkCode(event: SubmitEvent) {
		event.preventDefault();
		status = 'checking';
		errorMessage = '';

		const { error } = await supabase.auth.verifyOtp({
			email: email.trim().toLowerCase(),
			token: code.replace(/\s/g, ''),
			type: 'email'
		});

		// On success, +page.svelte notices the login and removes this form.
		if (error) {
			console.error(error);
			status = 'sent';
			errorMessage = 'That code didn’t work. Check it, or go back and get a new one.';
		}
	}

	function startOver() {
		status = 'idle';
		errorMessage = '';
	}
</script>

<section class="card" aria-labelledby="login-title">
	{#if status === 'sent' || status === 'checking'}
		<h2 id="login-title">Check your email</h2>
		<p>We emailed <strong>{email.trim()}</strong>. Open the link on this device, or type the code here.</p>
		<form onsubmit={checkCode}>
			<label for="code">Code from the email</label>
			<input id="code" inputmode="numeric" autocomplete="one-time-code" required bind:value={code} />
			{#if errorMessage}<p class="error" role="alert">{errorMessage}</p>{/if}
			<button type="submit" disabled={status === 'checking'}>
				{status === 'checking' ? 'Checking…' : 'Log in'}
			</button>
		</form>
		<button type="button" class="link" onclick={startOver}>Go back</button>
	{:else}
		<h2 id="login-title">Welcome, family</h2>
		<p>Enter your email and we’ll send you a link and a code to log in. No password needed.</p>
		<form onsubmit={sendLink}>
			<label for="email">Email</label>
			<input id="email" type="email" autocomplete="email" required bind:value={email} />
			{#if errorMessage}<p class="error" role="alert">{errorMessage}</p>{/if}
			<button type="submit" disabled={status === 'sending'}>
				{status === 'sending' ? 'Sending…' : 'Email me'}
			</button>
		</form>
	{/if}
</section>

<style>
	.card {
		position: absolute;
		z-index: 3;
		top: 50%;
		left: 50%;
		translate: -50% -50%;
		box-sizing: border-box;
		width: min(380px, calc(100% - 32px));
		padding: 26px;
		border-radius: 14px;
		background: #fffaf1;
		color: #33261f;
		box-shadow: 0 10px 40px rgb(0 0 0 / 45%);
	}

	h2 {
		margin: 0;
		font-family: Georgia, serif;
		font-size: 1.6rem;
	}

	p {
		line-height: 1.5;
		overflow-wrap: anywhere;
	}

	label {
		display: block;
		margin-bottom: 6px;
		font-weight: 600;
	}

	input {
		box-sizing: border-box;
		width: 100%;
		height: 48px;
		padding: 0 12px;
		border: 1px solid #8f7a6c;
		border-radius: 8px;
		background: #fff;
		color: inherit;
		font: inherit; /* 16px or more stops iPhones from zooming in on the box */
	}

	button {
		width: 100%;
		height: 48px;
		margin-top: 14px;
		border: 0;
		border-radius: 8px;
		background: #a83426;
		color: #fff;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	button:disabled {
		opacity: 0.6;
		cursor: default;
	}

	button.link {
		margin-top: 6px;
		background: none;
		color: #a83426;
		text-decoration: underline;
	}

	.error {
		margin: 10px 0 0;
		color: #a83426;
	}
</style>

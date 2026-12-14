<script lang="ts">
	import { onMount } from 'svelte';
	import Globe from '#lib/Globe.svelte';
	import LoginForm from '#lib/LoginForm.svelte';
	import MemoryForm from '#lib/MemoryForm.svelte';
	import MemoryPanel from '#lib/MemoryPanel.svelte';
	import { removePhoto } from '#lib/photos.ts';
	import { deletePin, getMember, getPins, supabase } from '#lib/supabase.ts';
	import type { Location, Member, Pin } from '#lib/types.ts';

	// $state makes a variable reactive: changing it updates the page.
	let checkingLogin = $state(true);
	let email = $state<string | null>(null);
	let userId = $state('');
	let member = $state.raw<Member | null>(null);
	let pins = $state.raw<Pin[]>([]);
	let message = $state('');
	let selectedId = $state<string | null>(null);

	// Adding or editing: "placing" waits for a tap on the globe, then "form" shows the form.
	let step = $state<'view' | 'placing' | 'form'>('view');
	let editingPin = $state.raw<Pin | null>(null);
	let draft = $state.raw<Location | null>(null);

	// $derived recalculates whenever the values it uses change.
	const selectedPin = $derived(pins.find((pin) => pin.id === selectedId));

	// Supabase calls this once when the page opens, then again on every login or logout.
	onMount(() => {
		const { data } = supabase.auth.onAuthStateChange((_event, session) => {
			email = session?.user.email ?? null;
			userId = session?.user.id ?? '';
			checkingLogin = false;
		});
		return () => data.subscription.unsubscribe();
	});

	// Load the memories when someone logs in, and clear them when they log out.
	$effect(() => {
		const currentEmail = email;
		let outdated = false;

		pins = [];
		member = null;
		selectedId = null;
		stopEditing();
		message = '';
		if (!currentEmail) return;

		async function load(loginEmail: string) {
			try {
				const loadedMember = await getMember(loginEmail);
				const loadedPins = loadedMember ? await getPins() : [];
				if (outdated) return;

				member = loadedMember;
				pins = loadedPins;
				if (!loadedMember) message = `${loginEmail} isn’t on the family list yet. Ask the person who runs this map to add you.`;
			} catch (error) {
				console.error(error);
				if (!outdated) message = 'The memories couldn’t be loaded. Check your connection and refresh the page.';
			}
		}
		load(currentEmail);

		// Runs if the login changes before loading has finished.
		return () => (outdated = true);
	});

	function startAdding() {
		selectedId = null;
		step = 'placing';
	}

	function startEditing(pin: Pin) {
		editingPin = pin;
		draft = { lat: pin.lat, lng: pin.lng };
		selectedId = null;
		step = 'form';
	}

	function stopEditing() {
		step = 'view';
		editingPin = null;
		draft = null;
	}

	function placePin(location: Location) {
		draft = location;
		step = 'form';
	}

	function showSavedPin(saved: Pin) {
		pins = [...pins.filter((pin) => pin.id !== saved.id), saved];
		selectedId = saved.id;
		stopEditing();
	}

	async function deleteMemory(pin: Pin) {
		await deletePin(pin.id);
		removePhoto(pin.photo_url);
		pins = pins.filter((other) => other.id !== pin.id);
		selectedId = null;
	}
</script>

<svelte:head>
	<title>Family Memory Map</title>
</svelte:head>

<main>
	<h1>Family Memory Map</h1>
	<!-- The other pins are hidden while placing one, so they don't get in the way. -->
	<Globe
		pins={step === 'view' ? pins : []}
		{selectedId}
		onselect={(pin) => (selectedId = pin.id)}
		{draft}
		placing={step !== 'view'}
		onplace={placePin}
	/>

	{#if selectedPin}
		<MemoryPanel
			pin={selectedPin}
			canEdit={member?.is_admin || selectedPin.added_by === userId}
			onclose={() => (selectedId = null)}
			onedit={() => startEditing(selectedPin)}
			ondelete={() => deleteMemory(selectedPin)}
		/>
	{/if}

	{#if step === 'placing'}
		<div class="placing">
			<span>Zoom in, then tap where it happened.</span>
			<button type="button" onclick={stopEditing}>Cancel</button>
		</div>
	{:else if step === 'form' && draft}
		<MemoryForm
			pin={editingPin}
			location={draft}
			{userId}
			onsaved={showSavedPin}
			oncancel={stopEditing}
		/>
	{:else if member && !selectedPin}
		<button type="button" class="add" onclick={startAdding}>+ Add a memory</button>
	{/if}

	{#if message}
		<p class="message" role="status">{message}</p>
	{/if}

	{#if email}
		<div class="account">
			<span>{member?.display_name ?? email}</span>
			<!-- "local" logs out this device only, not the person's other devices. -->
			<button type="button" onclick={() => supabase.auth.signOut({ scope: 'local' })}>Log out</button>
		</div>
	{:else if !checkingLogin}
		<LoginForm />
	{/if}
</main>

<style>
	:global(body) {
		margin: 0;
		font-family: system-ui, sans-serif;
	}

	main {
		position: fixed;
		inset: 0;
		overflow: hidden;
		background: radial-gradient(circle at center, #1d2c4d, #070b16 75%);
	}

	h1,
	.message,
	.placing,
	.account {
		position: absolute;
		z-index: 2;
		margin: 0;
		padding: 6px 14px;
		border-radius: 8px;
		background: rgb(7 11 22 / 70%);
		color: #fff;
	}

	h1 {
		top: 10px;
		left: 52px;
		font-family: Georgia, serif;
		font-size: 1.4rem;
		pointer-events: none;
	}

	.message,
	.placing {
		top: 70px;
		left: 50%;
		translate: -50%;
		box-sizing: border-box;
		width: max-content;
		max-width: calc(100% - 120px);
		line-height: 1.4;
		overflow-wrap: anywhere;
	}

	.placing {
		display: flex;
		align-items: center;
		gap: 14px;
	}

	.add {
		position: absolute;
		z-index: 2;
		bottom: 24px;
		left: 50%;
		translate: -50%;
		height: 52px;
		padding: 0 24px;
		border: 0;
		border-radius: 26px;
		background: #a83426;
		color: #fff;
		font: inherit;
		font-weight: 600;
		white-space: nowrap;
		box-shadow: 0 4px 16px rgb(0 0 0 / 40%);
		cursor: pointer;
	}

	.account {
		right: 10px;
		bottom: 10px;
		display: flex;
		align-items: center;
		gap: 12px;
		max-width: calc(100% - 48px);
		font-size: 0.95rem;
		overflow-wrap: anywhere;
	}

	.placing button,
	.account button {
		flex-shrink: 0;
		min-height: 32px;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-decoration: underline;
		cursor: pointer;
	}

	/* On phones, sit above the map credits instead of on top of them. */
	@media (max-width: 700px) {
		.account {
			bottom: 46px;
		}

		.add {
			bottom: 104px;
		}
	}
</style>

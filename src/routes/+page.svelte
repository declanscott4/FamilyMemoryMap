<script lang="ts">
	import { onMount } from 'svelte';
	import Globe from '#lib/Globe.svelte';
	import LoginForm from '#lib/LoginForm.svelte';
	import MemoryForm from '#lib/MemoryForm.svelte';
	import MemoryPanel from '#lib/MemoryPanel.svelte';
	import { combinePhotoDetails, readPhotoDetails } from '#lib/photoDetails.ts';
	import { removePhotos } from '#lib/photos.ts';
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

	// The chosen filters. Empty means "show everything".
	let personFilter = $state('');
	let yearFilter = $state('');

	// Adding or editing: "placing" waits for a tap on the globe, then "form" shows the form.
	let step = $state<'view' | 'placing' | 'form'>('view');
	let editingPin = $state.raw<Pin | null>(null);
	let draft = $state.raw<Location | null>(null);
	let startPhotos = $state.raw<File[]>([]);
	// Why the photos chosen with "Start with photos" couldn't place the pin.
	let placingNote = $state<'' | 'no-location' | 'places-differ'>('');

	// $derived recalculates whenever the values it uses change.
	const people = $derived([...new Set(pins.map((pin) => pin.added_by_name))].sort());
	const years = $derived([...new Set(pins.map(getYear))].sort().reverse());
	const visiblePins = $derived(
		pins.filter(
			(pin) =>
				(!personFilter || pin.added_by_name === personFilter) &&
				(!yearFilter || getYear(pin) === yearFilter)
		)
	);
	const selectedPin = $derived(visiblePins.find((pin) => pin.id === selectedId));

	// Memories already opened, so "Random memory" doesn't repeat until all have been shown.
	const seenIds = new Set<string>();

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
		clearFilters();
		seenIds.clear();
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

	function getYear(pin: Pin) {
		return pin.date_visited.slice(0, 4);
	}

	function clearFilters() {
		personFilter = '';
		yearFilter = '';
	}

	function openPin(pin: Pin) {
		seenIds.add(pin.id);
		selectedId = pin.id;
	}

	function openRandomPin() {
		let choices = visiblePins.filter((pin) => !seenIds.has(pin.id));
		if (choices.length === 0) {
			// Everything has been shown, so start again (but not with the one that's open now).
			seenIds.clear();
			choices = visiblePins.filter((pin) => pin.id !== selectedId);
		}
		if (choices.length > 0) openPin(choices[Math.floor(Math.random() * choices.length)]);
	}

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
		startPhotos = [];
		placingNote = '';
	}

	// "Start with photos": if all the photos say they were taken in one place, put the pin there.
	async function startWithPhotos(event: Event & { currentTarget: HTMLInputElement }) {
		const files = [...(event.currentTarget.files ?? [])];
		if (files.length === 0) return;
		const { location, placesDiffer } = combinePhotoDetails(await Promise.all(files.map(readPhotoDetails)));
		if (step !== 'placing') return; // They cancelled or tapped the map in the meantime.
		startPhotos = files;
		if (location) placePin(location);
		else placingNote = placesDiffer ? 'places-differ' : 'no-location';
	}

	function placePin(location: Location) {
		draft = location;
		step = 'form';
	}

	function showSavedPin(saved: Pin) {
		pins = [...pins.filter((pin) => pin.id !== saved.id), saved];
		clearFilters(); // Otherwise a filter could hide the memory that was just saved.
		openPin(saved);
		stopEditing();
	}

	async function deleteMemory(pin: Pin) {
		await deletePin(pin.id);
		removePhotos(pin.photo_urls);
		pins = pins.filter((other) => other.id !== pin.id);
		selectedId = null;
		if (visiblePins.length === 0) clearFilters();
	}
</script>

<svelte:head>
	<title>Family Memory Map</title>
</svelte:head>

<main>
	<h1>Family Memory Map</h1>
	<!-- The other pins are hidden while placing one, so they don't get in the way. -->
	<Globe
		pins={step === 'view' ? visiblePins : []}
		{selectedId}
		onselect={openPin}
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
			{#if placingNote === 'places-differ'}
				<p role="status">These photos were taken in different places. Zoom in, then tap where this memory belongs.</p>
			{:else if placingNote === 'no-location'}
				<p role="status">
					{startPhotos.length > 1 ? 'These photos don’t' : 'This photo doesn’t'} say where {startPhotos.length > 1 ? 'they were' : 'it was'} taken.
					Zoom in, then tap the place on the map.
				</p>
			{:else}
				<label class="start-photo">
					Start with photos
					<input type="file" multiple accept="image/jpeg,image/png,image/webp" onchange={startWithPhotos} />
				</label>
				<p>Or zoom in and tap where it happened.</p>
			{/if}
			<button type="button" onclick={stopEditing}>Cancel</button>
		</div>
	{:else if step === 'form' && draft}
		<MemoryForm
			pin={editingPin}
			location={draft}
			{userId}
			{startPhotos}
			onmove={placePin}
			onsaved={showSavedPin}
			oncancel={stopEditing}
		/>
	{:else if member}
		{#if pins.length > 0 && !selectedPin}
			<div class="filters">
				<select aria-label="Show memories added by" bind:value={personFilter}>
					<option value="">Everyone</option>
					{#each people as person (person)}<option>{person}</option>{/each}
				</select>
				<select aria-label="Show memories from" bind:value={yearFilter}>
					<option value="">Any year</option>
					{#each years as year (year)}<option>{year}</option>{/each}
				</select>
			</div>
			{#if visiblePins.length === 0}
				<p class="message no-matches" role="status">No memories match. Try another person or year.</p>
			{/if}
		{/if}

		<div class="toolbar" class:beside-panel={selectedPin}>
			<button type="button" onclick={startAdding}>+ Add a memory</button>
			{#if visiblePins.length > 1}
				<button type="button" class="random" onclick={openRandomPin}>Random memory</button>
			{/if}
		</div>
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
	/* --panel-width is shared with MemoryPanel, MemoryForm and Globe. */
	:global(:root) {
		--panel-width: 400px;
	}

	/* TVs and other big screens: larger text and a wider panel, to read from across the room. */
	@media (min-width: 1600px) {
		:global(:root) {
			--panel-width: 600px;
			font-size: 24px;
		}
	}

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
		top: 8px;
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
		flex-direction: column;
		align-items: center;
		gap: 8px;
		max-width: min(340px, calc(100% - 120px));
		padding: 14px;
		text-align: center;
	}

	.placing p {
		margin: 0;
	}

	.start-photo {
		position: relative;
		display: grid;
		place-items: center;
		min-height: 48px;
		padding: 0 20px;
		border-radius: 24px;
		background: #fffaf1;
		color: #33261f;
		font-weight: 600;
		cursor: pointer;
	}

	/* Invisible, but covers the label, so it still works with a keyboard and screen readers. */
	.start-photo input {
		position: absolute;
		inset: 0;
		width: 100%;
		opacity: 0;
		cursor: pointer;
	}

	.start-photo:focus-within {
		outline: 3px solid #e79a1c;
		outline-offset: 2px;
	}

	.filters {
		position: absolute;
		z-index: 2;
		top: 60px;
		left: 52px;
		display: flex;
		gap: 8px;
	}

	.filters select {
		max-width: 10rem;
		height: 44px;
		padding: 0 10px;
		border: 1px solid #8f9ab3;
		border-radius: 8px;
		background: #121a2e;
		color: #fff;
		font: inherit;
	}

	.no-matches {
		top: 120px;
	}

	.toolbar {
		position: absolute;
		z-index: 2;
		bottom: 48px;
		left: 50%;
		translate: -50%;
		display: flex;
		gap: 10px;
	}

	/* While a memory is open, use the middle of the space that's left next to the panel. */
	.toolbar.beside-panel {
		left: calc((100% - var(--panel-width)) / 2);
	}

	.toolbar button {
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

	.toolbar button.random {
		background: #fffaf1;
		color: #33261f;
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

	/* No room for the buttons next to an open memory on smaller screens. */
	@media (max-width: 1000px) {
		.toolbar.beside-panel {
			display: none;
		}
	}

	/* Stops iPhones zooming in when a button is tapped twice quickly. Looks the same everywhere. */
	:global(button, select, label) {
		touch-action: manipulation;
	}

	/* On phones, sit above the map credits instead of on top of them. */
	@media (max-width: 700px) {
		.account {
			bottom: 46px;
		}

		/* The zoom buttons are hidden on phones, so use the space they leave. */
		h1 {
			left: 50%;
			translate: -50%;
			white-space: nowrap;
		}

		.filters {
			left: 50%;
			translate: -50%;
		}

		.filters select {
			max-width: none;
			width: 9.5rem;
		}

		/* "Start with photos" sits at the bottom, in easy reach of a thumb, leaving the globe clear. */
		.placing {
			top: auto;
			bottom: 96px;
			width: calc(100% - 24px);
			max-width: 420px;
			padding: 18px 16px 12px;
		}

		.start-photo {
			width: 100%;
			box-sizing: border-box;
			min-height: 52px;
			border-radius: 26px;
			background: #a83426;
			color: #fff;
		}

		.toolbar {
			bottom: 96px;
			gap: 8px;
		}

		.toolbar button {
			padding: 0 14px;
		}
	}
</style>

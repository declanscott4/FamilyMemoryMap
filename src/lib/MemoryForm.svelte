<script lang="ts">
	import { untrack } from 'svelte';
	import { removePhoto, shrinkPhoto, uploadPhoto } from './photos.ts';
	import { savePin } from './supabase.ts';
	import type { Location, Pin } from './types.ts';

	type Props = {
		/** The memory being edited, or null when adding a new one. */
		pin: Pin | null;
		location: Location;
		userId: string;
		onsaved: (pin: Pin) => void;
		oncancel: () => void;
	};

	let { pin, location, userId, onsaved, oncancel }: Props = $props();

	// Copy the starting values once. `untrack` tells Svelte we don't want later changes.
	const original = untrack(() => pin);
	let title = $state(original?.title ?? '');
	let story = $state(original?.story ?? '');
	let date = $state(original?.date_visited ?? '');

	let photo = $state.raw<File | null>(null);
	let preview = $state('');
	let shrinking = $state(false);
	let saving = $state(false);
	let errorMessage = $state('');

	// Today's date on this device, as YYYY-MM-DD.
	const now = new Date();
	const today = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

	async function choosePhoto(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		if (!file) return;

		errorMessage = '';
		shrinking = true;
		try {
			photo = await shrinkPhoto(file);
			preview = URL.createObjectURL(photo);
		} catch (error) {
			console.error(error);
			input.value = '';
			photo = null;
			preview = '';
			errorMessage = 'That photo couldn’t be opened. Please try a JPEG or PNG.';
		}
		shrinking = false;
	}

	// Free the old preview picture's memory when it changes or the form closes.
	$effect(() => {
		const oldPreview = preview;
		return () => URL.revokeObjectURL(oldPreview);
	});

	async function save(event: SubmitEvent) {
		event.preventDefault();
		saving = true;
		errorMessage = '';

		let newPhotoPath: string | null = null;
		try {
			if (photo) newPhotoPath = await uploadPhoto(photo, userId);
			const oldPhotoPath = original?.photo_url ?? null;

			const saved = await savePin(original?.id ?? null, {
				title: title.trim(),
				story: story.trim(),
				date_visited: date,
				lat: location.lat,
				lng: location.lng,
				photo_url: newPhotoPath ?? oldPhotoPath
			});

			if (newPhotoPath) removePhoto(oldPhotoPath);
			onsaved(saved);
		} catch (error) {
			console.error(error);
			removePhoto(newPhotoPath);
			saving = false;
			errorMessage = 'The memory couldn’t be saved. Check your connection and try again.';
		}
	}
</script>

<form class="panel" onsubmit={save} aria-labelledby="form-title">
	<h2 id="form-title">{original ? 'Edit memory' : 'Add a memory'}</h2>
	<p class="hint">Drag the gold pin, or tap the map, to move it.</p>

	<label for="title">Title</label>
	<input id="title" required maxlength="120" pattern=".*\S.*" bind:value={title} />

	<label for="photo">{original?.photo_url ? 'New photo (optional)' : 'Photo (optional)'}</label>
	<!-- Listing these types makes iPhones convert their HEIC photos to JPEG. -->
	<input id="photo" type="file" accept="image/jpeg,image/png,image/webp" onchange={choosePhoto} />
	{#if shrinking}
		<p class="hint" role="status">Getting the photo ready…</p>
	{:else if preview}
		<img src={preview} alt="The one you chose" />
	{/if}

	<label for="story">Story</label>
	<textarea id="story" required rows="5" maxlength="5000" bind:value={story}></textarea>

	<label for="date">Date</label>
	<input id="date" type="date" required max={today} bind:value={date} />

	{#if errorMessage}<p class="error" role="alert">{errorMessage}</p>{/if}

	<div class="buttons">
		<button type="button" class="cancel" disabled={saving} onclick={oncancel}>Cancel</button>
		<button type="submit" disabled={saving || shrinking}>{saving ? 'Saving…' : 'Save memory'}</button>
	</div>
</form>

<style>
	.panel {
		position: absolute;
		z-index: 3; /* above the map's own buttons and credits */
		top: 16px;
		right: 16px;
		box-sizing: border-box;
		width: 400px;
		max-height: calc(100% - 32px);
		overflow-y: auto;
		padding: 22px 24px 24px;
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

	.hint {
		margin: 6px 0 0;
		color: #7a6355;
		font-size: 0.95rem;
	}

	label {
		display: block;
		margin: 16px 0 6px;
		font-weight: 600;
	}

	input,
	textarea {
		box-sizing: border-box;
		width: 100%;
		min-height: 48px;
		padding: 10px 12px;
		border: 1px solid #8f7a6c;
		border-radius: 8px;
		background: #fff;
		color: inherit;
		font: inherit; /* 16px or more stops iPhones from zooming in on the box */
	}

	textarea {
		display: block;
		resize: vertical;
		line-height: 1.5;
	}

	img {
		display: block;
		width: 100%;
		max-height: 220px;
		margin-top: 10px;
		border-radius: 8px;
		object-fit: cover;
	}

	.buttons {
		display: flex;
		gap: 10px;
		margin-top: 20px;
	}

	button {
		flex: 1;
		height: 48px;
		border: 1px solid #a83426;
		border-radius: 8px;
		background: #a83426;
		color: #fff;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	button.cancel {
		flex: 0 0 110px;
		background: none;
		color: #a83426;
	}

	button:disabled {
		opacity: 0.6;
		cursor: default;
	}

	.error {
		margin: 14px 0 0;
		color: #a83426;
	}

	/* Phones: a sheet along the bottom, leaving room to see and drag the pin above it. */
	@media (max-width: 700px) {
		.panel {
			top: auto;
			left: 0;
			right: 0;
			bottom: 0;
			width: auto;
			max-height: 58dvh;
			padding-bottom: calc(24px + env(safe-area-inset-bottom));
			border-radius: 18px 18px 0 0;
		}
	}
</style>

<script lang="ts">
	import { onDestroy, onMount, untrack } from 'svelte';
	import { combinePhotoDetails, getToday, metresBetween, readPhotoDetails } from './photoDetails.ts';
	import type { PhotoDetails } from './photoDetails.ts';
	import { getPhotoLinks, removePhotos, shrinkPhoto, uploadPhoto } from './photos.ts';
	import { savePin } from './supabase.ts';
	import type { Location, Pin } from './types.ts';

	type Props = {
		/** The memory being edited, or null when adding a new one. */
		pin: Pin | null;
		location: Location;
		userId: string;
		/** Photos chosen before the form opened, if any. */
		startPhotos: File[];
		onmove: (location: Location) => void;
		onsaved: (pin: Pin) => void;
		oncancel: () => void;
	};

	/** A photo chosen in this form, shrunk and ready to upload. */
	type NewPhoto = {
		file: File;
		preview: string;
		details: PhotoDetails;
	};

	/** Matches the limit in supabase/08_multiple_photos.sql. */
	const MAX_PHOTOS = 10;

	let { pin, location, userId, startPhotos, onmove, onsaved, oncancel }: Props = $props();

	// Copy the starting values once. `untrack` tells Svelte we don't want later changes.
	const original = untrack(() => pin);
	let title = $state(original?.title ?? '');
	let story = $state(original?.story ?? '');
	let date = $state(original?.date_visited ?? '');

	// Photos already saved with this memory (when editing), and links to show them.
	let keptPaths = $state.raw<string[]>(original?.photo_urls ?? []);
	let linksByPath = $state.raw<Record<string, string>>({});
	let newPhotos = $state.raw<NewPhoto[]>([]);

	let dateFromPhotos = $state('');
	let preparing = $state(''); // Progress text while photos are being read and shrunk
	let saving = $state('');
	let photoMessage = $state('');
	let errorMessage = $state('');

	const today = getToday();
	const photoCount = $derived(keptPaths.length + newPhotos.length);
	const busy = $derived(preparing !== '' || saving !== '');

	// The place and date that the new photos agree on. Saved photos no longer have this hidden data.
	const combined = $derived(combinePhotoDetails(newPhotos.map((photo) => photo.details)));
	// Offer to move the pin if the photos were taken somewhere else (more than about 100 m away).
	const canMoveToPhotos = $derived(
		combined.location !== null && metresBetween(combined.location, location) > 100
	);

	onMount(() => {
		if (startPhotos.length > 0) addPhotos(startPhotos);
		if (keptPaths.length > 0) {
			getPhotoLinks(keptPaths).then(
				(links) => (linksByPath = Object.fromEntries(keptPaths.map((path, i) => [path, links[i]]))),
				(error) => console.error(error)
			);
		}
	});

	// Free the preview pictures' memory when the form closes.
	onDestroy(() => newPhotos.forEach((photo) => URL.revokeObjectURL(photo.preview)));

	async function choosePhotos(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const files = [...(input.files ?? [])];
		input.value = ''; // Lets the same photos be chosen again later.
		if (files.length > 0) await addPhotos(files);
	}

	async function addPhotos(files: File[]) {
		errorMessage = '';
		photoMessage = '';
		const room = MAX_PHOTOS - photoCount;
		if (files.length > room) {
			photoMessage = `A memory can have up to ${MAX_PHOTOS} photos, so only the first ${Math.max(room, 0)} were used.`;
			files = files.slice(0, Math.max(room, 0));
		}

		let failed = 0;
		for (const [index, file] of files.entries()) {
			preparing = files.length > 1 ? `Getting photos ready (${index + 1} of ${files.length})…` : 'Getting the photo ready…';
			try {
				// Read the date and place first, because shrinking removes them.
				const details = await readPhotoDetails(file);
				const shrunk = await shrinkPhoto(file);
				newPhotos = [...newPhotos, { file: shrunk, preview: URL.createObjectURL(shrunk), details }];
			} catch (error) {
				console.error(error);
				failed++;
			}
		}
		preparing = '';

		if (failed > 0) {
			errorMessage = failed === 1
				? 'One photo couldn’t be opened. Please try a JPEG or PNG.'
				: `${failed} photos couldn’t be opened. Please try JPEGs or PNGs.`;
		}
		updateDateFromPhotos();
	}

	function removeNewPhoto(photo: NewPhoto) {
		URL.revokeObjectURL(photo.preview);
		newPhotos = newPhotos.filter((other) => other !== photo);
		photoMessage = '';
		updateDateFromPhotos();
	}

	function removeKeptPhoto(path: string) {
		keptPaths = keptPaths.filter((other) => other !== path);
		photoMessage = '';
	}

	/** Fills in the earliest date from the photos, but never replaces a date the person typed. */
	function updateDateFromPhotos() {
		const typedByPerson = date !== '' && date !== dateFromPhotos;
		if (typedByPerson) return;
		date = combined.date ?? '';
		dateFromPhotos = combined.date ?? '';
	}

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return; // Still getting photos ready, or already saving.
		errorMessage = '';

		const uploaded: string[] = [];
		try {
			for (const [index, photo] of newPhotos.entries()) {
				saving = newPhotos.length > 1 ? `Uploading photo ${index + 1} of ${newPhotos.length}…` : 'Uploading photo…';
				uploaded.push(await uploadPhoto(photo.file, userId));
			}
			saving = 'Saving…';

			const photoUrls = [...keptPaths, ...uploaded];
			const saved = await savePin(original?.id ?? null, {
				title: title.trim(),
				story: story.trim(),
				date_visited: date,
				lat: location.lat,
				lng: location.lng,
				photo_urls: photoUrls,
				photo_url: photoUrls[0] ?? null
			});

			// Tidy up the saved photos that were removed in this form.
			removePhotos((original?.photo_urls ?? []).filter((path) => !keptPaths.includes(path)));
			onsaved(saved);
		} catch (error) {
			console.error(error);
			removePhotos(uploaded);
			saving = '';
			errorMessage = 'The memory couldn’t be saved. Check your connection and try again.';
		}
	}
</script>

<form class="panel" onsubmit={save} aria-labelledby="form-title">
	<h2 id="form-title">{original ? 'Edit memory' : 'Add a memory'}</h2>
	<p class="hint">Drag the gold pin, or tap the map, to move it.</p>

	<label for="title">Title</label>
	<input id="title" required maxlength="120" pattern=".*\S.*" bind:value={title} />

	<label for="photos">Photos (optional, up to {MAX_PHOTOS})</label>
	{#if photoCount > 0}
		<ul class="thumbnails">
			{#each keptPaths as path, i (path)}
				<li>
					{#if linksByPath[path]}<img src={linksByPath[path]} alt="Saved photo {i + 1}" />{/if}
					<button type="button" class="remove" aria-label="Remove saved photo {i + 1}" disabled={busy} onclick={() => removeKeptPhoto(path)}>✕</button>
				</li>
			{/each}
			{#each newPhotos as photo, i (photo.preview)}
				<li>
					<img src={photo.preview} alt="New photo {i + 1}" />
					<button type="button" class="remove" aria-label="Remove new photo {i + 1}" disabled={busy} onclick={() => removeNewPhoto(photo)}>✕</button>
				</li>
			{/each}
		</ul>
	{/if}
	{#if photoCount < MAX_PHOTOS}
		<!-- On phones the box looks like a button (see the styles); computers show the normal box. -->
		<div class="add-photos" class:disabled={busy}>
			<span aria-hidden="true">{photoCount > 0 ? '+ Add more photos' : '+ Add photos'}</span>
			<!-- Listing these types makes iPhones convert their HEIC photos to JPEG. -->
			<input
				id="photos"
				type="file"
				multiple
				accept="image/jpeg,image/png,image/webp"
				disabled={busy}
				onchange={choosePhotos}
			/>
		</div>
	{/if}
	{#if preparing}<p class="hint" role="status">{preparing}</p>{/if}
	{#if photoMessage}<p class="hint" role="status">{photoMessage}</p>{/if}

	{#if !preparing && combined.placesDiffer}
		<p class="hint">These photos were taken in different places, so the pin wasn’t moved. Put it where this memory belongs.</p>
	{:else if !preparing && combined.location && canMoveToPhotos}
		<button type="button" class="move" onclick={() => combined.location && onmove(combined.location)}>
			Move the pin to where {newPhotos.length > 1 ? 'these photos were' : 'this photo was'} taken
		</button>
	{/if}

	<label for="story">Story (optional)</label>
	<textarea id="story" rows="5" maxlength="5000" bind:value={story}></textarea>

	<label for="date">Date</label>
	<input id="date" type="date" required max={today} bind:value={date} />
	{#if dateFromPhotos && date === dateFromPhotos}
		<p class="hint">Filled in from your {newPhotos.length > 1 ? 'photos (the earliest day)' : 'photo'}. Change it if it’s wrong.</p>
	{/if}

	{#if errorMessage}<p class="error" role="alert">{errorMessage}</p>{/if}

	<div class="buttons">
		<button type="button" class="cancel" disabled={saving !== ''} onclick={oncancel}>Cancel</button>
		<button type="submit" disabled={busy}>{saving || 'Save memory'}</button>
	</div>
</form>

<style>
	.panel {
		position: absolute;
		z-index: 3; /* above the map's own buttons and credits */
		top: 16px;
		right: 16px;
		box-sizing: border-box;
		width: var(--panel-width);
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

	.thumbnails {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 8px;
		margin: 0 0 10px;
		padding: 0;
		list-style: none;
	}

	.thumbnails li {
		position: relative;
		aspect-ratio: 1;
		border-radius: 8px;
		background: #eadfce;
		overflow: hidden;
	}

	.thumbnails img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	button.remove {
		position: absolute;
		top: 4px;
		right: 4px;
		width: 36px;
		height: 36px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: rgb(51 38 31 / 85%);
		font-size: 0.9rem;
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

	button.move {
		width: 100%;
		height: auto;
		min-height: 48px;
		margin-top: 10px;
		padding: 8px 12px;
		background: none;
		color: #a83426;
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
	.add-photos span {
		display: none;
	}

	@media (max-width: 700px) {
		/* The real file box is invisible but covers the button, so tapping anywhere on it works. */
		.add-photos {
			position: relative;
			display: grid;
			place-items: center;
			min-height: 48px;
			border: 1px dashed #a83426;
			border-radius: 8px;
			color: #a83426;
			font-weight: 600;
		}

		.add-photos span {
			display: inline;
		}

		.add-photos input {
			position: absolute;
			inset: 0;
			height: 100%;
			opacity: 0;
		}

		.add-photos.disabled {
			opacity: 0.6;
		}

		.add-photos:focus-within {
			outline: 3px solid #e79a1c;
			outline-offset: 2px;
		}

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

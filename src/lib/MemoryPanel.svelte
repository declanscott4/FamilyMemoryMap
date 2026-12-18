<script lang="ts">
	import { onDestroy } from 'svelte';
	import { getPhotoLinks } from './photos.ts';
	import type { Pin } from './types.ts';

	type Props = {
		pin: Pin;
		/** True if this person may change the memory. The database checks this too. */
		canEdit: boolean;
		onclose: () => void;
		onedit: () => void;
		ondelete: () => Promise<void>;
	};

	let { pin, canEdit, onclose, onedit, ondelete }: Props = $props();

	// One link per photo. An empty link means it's still loading, or couldn't be found.
	let links = $state.raw<string[]>([]);
	let linksFailed = $state(false);
	// Which photo is shown full size, or null for none.
	let viewing = $state<number | null>(null);
	// On phones, the viewer's arrows fade away after a moment so the whole photo can be seen.
	let arrowsShown = $state(true);
	let hideArrowsTimer: ReturnType<typeof setTimeout> | undefined;
	// Where a finger first touched the photo viewer, to tell a swipe from a tap.
	let touchStart: { x: number; y: number } | null = null;
	let deleteStep = $state<'none' | 'asking' | 'deleting' | 'failed'>('none');

	// Dates have no time zone, so format them as UTC. Otherwise some people would see the day before.
	const formattedDate = $derived(
		new Date(pin.date_visited).toLocaleDateString(undefined, {
			dateStyle: 'long',
			timeZone: 'UTC'
		})
	);

	const photoCount = $derived(pin.photo_urls.length);

	// Get fresh photo links each time a memory is opened.
	$effect(() => {
		const paths = pin.photo_urls;
		let outdated = false;
		links = [];
		linksFailed = false;
		viewing = null;
		deleteStep = 'none';
		if (paths.length > 0) {
			getPhotoLinks(paths).then(
				(loaded) => {
					if (!outdated) links = loaded;
				},
				(error) => {
					console.error(error);
					if (!outdated) linksFailed = true;
				}
			);
		}
		return () => (outdated = true);
	});

	/** Shows the next (+1) or previous (-1) photo full size, wrapping around at the ends. */
	function step(by: number) {
		if (viewing !== null) viewing = (viewing + by + photoCount) % photoCount;
	}

	function openViewer(index: number) {
		viewing = index;
		showArrows();
	}

	/** Shows the arrows, then hides them again after 2 seconds. Only phones hide them (see the styles). */
	function showArrows() {
		arrowsShown = true;
		clearTimeout(hideArrowsTimer);
		hideArrowsTimer = setTimeout(() => (arrowsShown = false), 2000);
	}

	onDestroy(() => clearTimeout(hideArrowsTimer));

	function ontouchstart(event: TouchEvent) {
		const touch = event.touches[0];
		// Two fingers means zooming, not swiping.
		touchStart = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
	}

	function ontouchend(event: TouchEvent) {
		if (!touchStart) return;
		const touch = event.changedTouches[0];
		const dx = touch.clientX - touchStart.x;
		const dy = touch.clientY - touchStart.y;
		touchStart = null;
		// A mostly sideways move of 50 pixels or more is a swipe: left for the next photo, right for the one before.
		if (photoCount > 1 && Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
	}

	/** A tap or click on the photo (not on a button) brings the arrows back. */
	function onViewerClick(event: MouseEvent) {
		if (!(event.target instanceof Element && event.target.closest('button'))) showArrows();
	}

	function onkeydown(event: KeyboardEvent) {
		if (viewing === null) {
			if (event.key === 'Escape') onclose();
		} else if (event.key === 'Escape') viewing = null;
		else if (event.key === 'ArrowRight') step(1);
		else if (event.key === 'ArrowLeft') step(-1);
	}

	async function confirmDelete() {
		deleteStep = 'deleting';
		try {
			await ondelete();
		} catch (error) {
			console.error(error);
			deleteStep = 'failed';
		}
	}
</script>

<svelte:window {onkeydown} />

<aside class="panel" aria-label="Memory">
	<button class="close" type="button" aria-label="Close memory" onclick={onclose}>✕</button>

	<!-- #key rebuilds this part for each pin, so the scroll position and photo reset. -->
	{#key pin.id}
		<div class="scroll">
			{#if linksFailed}
				<div class="photo-space" role="status">The photos couldn’t be loaded.</div>
			{:else if photoCount > 0}
				<!-- A collage: two photos per row, with the first one across the top if the count is odd. -->
				<div class="collage" class:single={photoCount === 1} class:odd={photoCount % 2 === 1}>
					{#each pin.photo_urls as path, i (path)}
						<button type="button" class="tile" aria-label="Show photo {i + 1} of {photoCount} full size" onclick={() => openViewer(i)}>
							{#if links[i]}<img src={links[i]} alt="" />{/if}
						</button>
					{/each}
				</div>
			{/if}
			<div class="text" class:no-photo={photoCount === 0}>
				<h2>{pin.title}</h2>
				<p class="date">{formattedDate}</p>
				{#if pin.story}<p class="story">{pin.story}</p>{/if}
				<p class="author">Added by {pin.added_by_name}</p>

				{#if canEdit && (deleteStep === 'none' || deleteStep === 'failed')}
					{#if deleteStep === 'failed'}
						<p class="error" role="alert">The memory couldn’t be deleted. Please try again.</p>
					{/if}
					<div class="actions">
						<button type="button" onclick={onedit}>Edit</button>
						<button type="button" onclick={() => (deleteStep = 'asking')}>Delete</button>
					</div>
				{:else if canEdit}
					<p class="error">Delete this memory and its {photoCount === 1 ? 'photo' : 'photos'} for good?</p>
					<div class="actions">
						<button type="button" disabled={deleteStep === 'deleting'} onclick={confirmDelete}>
							{deleteStep === 'deleting' ? 'Deleting…' : 'Yes, delete it'}
						</button>
						<button type="button" disabled={deleteStep === 'deleting'} onclick={() => (deleteStep = 'none')}>
							Keep it
						</button>
					</div>
				{/if}
			</div>
		</div>
	{/key}

	{#if viewing !== null}
		<!-- Tapping and swiping are extras for touch screens. The buttons and arrow keys do the same. -->
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
		<div
			class="viewer"
			class:arrows-hidden={!arrowsShown}
			role="dialog"
			tabindex="-1"
			aria-modal="true"
			aria-label="Photo {viewing + 1} of {photoCount}"
			onclick={onViewerClick}
			{ontouchstart}
			{ontouchend}
		>
			{#if links[viewing]}<img src={links[viewing]} alt="{pin.title}, photo {viewing + 1} of {photoCount}" />{/if}
			<button type="button" class="viewer-close" aria-label="Close photo" onclick={() => (viewing = null)}>✕</button>
			{#if photoCount > 1}
				<button type="button" class="viewer-step previous" aria-label="Previous photo" onclick={() => { step(-1); showArrows(); }}>‹</button>
				<button type="button" class="viewer-step next" aria-label="Next photo" onclick={() => { step(1); showArrows(); }}>›</button>
				<p class="viewer-count">{viewing + 1} / {photoCount}</p>
			{/if}
		</div>
	{/if}
</aside>

<style>
	.panel {
		position: absolute;
		z-index: 3; /* above the map's own buttons and credits */
		top: 16px;
		right: 16px;
		bottom: 16px;
		width: var(--panel-width);
		display: flex;
		flex-direction: column;
		justify-content: center;
		pointer-events: none;
	}

	.scroll {
		max-height: 100%;
		overflow-y: auto;
		border-radius: 14px;
		background: #fffaf1;
		color: #33261f;
		box-shadow: 0 10px 40px rgb(0 0 0 / 45%);
		pointer-events: auto;
	}

	.collage {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 3px;
	}

	.tile {
		aspect-ratio: 4 / 3;
		padding: 0;
		border: 0;
		background: #eadfce;
		cursor: zoom-in;
		overflow: hidden;
	}

	/* An odd number of photos: the first one goes across the whole top row. */
	.collage.odd .tile:first-child {
		grid-column: 1 / -1;
	}

	.collage.single .tile {
		aspect-ratio: auto;
		max-height: 55vh;
	}

	.tile img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.tile:focus-visible {
		outline: 3px solid #e79a1c;
		outline-offset: -3px;
	}

	/* The full-size photo viewer covers the whole screen. */
	.viewer {
		position: fixed;
		z-index: 10;
		inset: 0;
		display: grid;
		place-items: center;
		background: rgb(7 11 22 / 94%);
		pointer-events: auto;
	}

	.viewer img {
		max-width: calc(100% - 24px);
		max-height: calc(100% - 100px);
		object-fit: contain;
	}

	.viewer button {
		position: absolute;
		width: 52px;
		height: 52px;
		border: 0;
		border-radius: 50%;
		background: rgb(255 250 241 / 90%);
		color: #33261f;
		font-size: 1.6rem;
		line-height: 1;
		cursor: pointer;
	}

	.viewer-close {
		top: 14px;
		right: 14px;
	}

	.viewer-step {
		top: 50%;
		translate: 0 -50%;
	}

	.previous {
		left: 14px;
	}

	.next {
		right: 14px;
	}

	.viewer-count {
		position: absolute;
		bottom: 14px;
		margin: 0;
		color: #fff;
	}

	/* Phones: smaller, see-through arrows that fade away (see showArrows). Computers keep them as they are. */
	@media (max-width: 700px) {
		.viewer .viewer-step {
			width: 40px;
			height: 40px;
			background: rgb(255 250 241 / 55%);
			font-size: 1.3rem;
			transition: opacity 0.4s;
		}

		/* Hidden arrows let taps through to the photo, which brings them back. */
		.viewer.arrows-hidden .viewer-step:not(:focus-visible) {
			opacity: 0;
			pointer-events: none;
		}
	}

	.viewer button:focus-visible {
		outline: 3px solid #e79a1c;
		outline-offset: 2px;
	}

	.text {
		padding: 22px 24px 24px;
	}

	.text.no-photo {
		padding-right: 72px;
	}

	h2 {
		margin: 0;
		font-family: Georgia, serif;
		font-size: 1.7rem;
		line-height: 1.2;
		overflow-wrap: anywhere;
	}

	.date,
	.author {
		margin: 6px 0 0;
		color: #7a6355;
		font-size: 0.95rem;
	}

	.story {
		margin: 18px 0;
		font-size: 1.1rem;
		line-height: 1.6;
		white-space: pre-line;
		overflow-wrap: anywhere;
	}

	.photo-space {
		display: grid;
		place-items: center;
		height: 200px;
		background: #eadfce;
		color: #6b574a;
	}

	.actions {
		display: flex;
		gap: 10px;
		margin-top: 16px;
	}

	.actions button {
		min-height: 44px;
		padding: 0 16px;
		border: 1px solid #a83426;
		border-radius: 8px;
		background: none;
		color: #a83426;
		font: inherit;
		cursor: pointer;
	}

	.error {
		margin: 16px 0 0;
		color: #a83426;
	}

	.close {
		/* The negative bottom margin pulls the card up underneath the button,
		   so the button always sits on the card's top corner. */
		align-self: flex-end;
		flex-shrink: 0;
		margin: 10px 10px -54px;
		z-index: 1;
		width: 44px;
		height: 44px;
		border: 0;
		border-radius: 50%;
		background: #33261f;
		color: #fff;
		font-size: 1.1rem;
		cursor: pointer;
		pointer-events: auto;
	}

	.close:focus-visible {
		outline: 3px solid #e79a1c;
		outline-offset: 2px;
	}

	/* Phones: a sheet along the bottom instead of a side panel. */
	@media (max-width: 700px) {
		.panel {
			top: auto;
			left: 0;
			right: 0;
			bottom: 0;
			width: auto;
			height: 58dvh;
			justify-content: flex-end;
		}

		.scroll {
			border-radius: 18px 18px 0 0;
			padding-bottom: env(safe-area-inset-bottom);
		}

		.collage.single .tile {
			max-height: 30dvh;
		}
	}
</style>

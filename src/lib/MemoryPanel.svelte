<script lang="ts">
	import { getPhotoLink } from './photos.ts';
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

	let photoLink = $state('');
	let photoFailed = $state(false);
	let deleteStep = $state<'none' | 'asking' | 'deleting' | 'failed'>('none');

	// Dates have no time zone, so format them as UTC. Otherwise some people would see the day before.
	const formattedDate = $derived(
		new Date(pin.date_visited).toLocaleDateString(undefined, {
			dateStyle: 'long',
			timeZone: 'UTC'
		})
	);

	// Get a fresh photo link each time a memory is opened.
	$effect(() => {
		const path = pin.photo_url;
		let outdated = false;
		photoLink = '';
		photoFailed = false;
		deleteStep = 'none';
		if (path) {
			getPhotoLink(path).then(
				(link) => {
					if (!outdated) photoLink = link;
				},
				(error) => {
					console.error(error);
					if (!outdated) photoFailed = true;
				}
			);
		}
		return () => (outdated = true);
	});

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

<svelte:window onkeydown={(event) => event.key === 'Escape' && onclose()} />

<aside class="panel" aria-label="Memory">
	<button class="close" type="button" aria-label="Close memory" onclick={onclose}>✕</button>

	<!-- #key rebuilds this part for each pin, so the scroll position and photo reset. -->
	{#key pin.id}
		<div class="scroll">
			{#if photoLink && !photoFailed}
				<img src={photoLink} alt={pin.title} onerror={() => (photoFailed = true)} />
			{:else if pin.photo_url}
				<div class="photo-space" role="status">
					{photoFailed ? 'The photo couldn’t be loaded.' : 'Loading photo…'}
				</div>
			{/if}
			<div class="text" class:no-photo={!pin.photo_url}>
				<h2>{pin.title}</h2>
				<p class="date">{formattedDate}</p>
				<p class="story">{pin.story}</p>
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
					<p class="error">Delete this memory and its photo for good?</p>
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

	img {
		display: block;
		width: 100%;
		max-height: 55vh;
		object-fit: cover;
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

		img {
			max-height: 30dvh;
		}
	}
</style>

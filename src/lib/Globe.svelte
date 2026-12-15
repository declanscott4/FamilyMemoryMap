<script lang="ts">
	import { onMount } from 'svelte';
	import { AttributionControl, Map, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl';
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import type { Location, Pin } from './types.ts';

	type Props = {
		pins: Pin[];
		selectedId: string | null;
		onselect: (pin: Pin) => void;
		/** Where the pin being added or edited is, or null if there isn't one. */
		draft: Location | null;
		/** True while tapping the map should place the pin. */
		placing: boolean;
		onplace: (location: Location) => void;
	};

	let { pins, selectedId, onselect, draft, placing, onplace }: Props = $props();

	let container: HTMLDivElement;
	// $state.raw: Svelte notices when `map` is assigned, but leaves the object itself alone.
	let map = $state.raw<Map>();
	let errorMessage = $state('');
	let isZoomedIn = false;
	let draftMarker: Marker | undefined;
	// True when the pin was just moved by hand, so the map should stay where it is.
	let movedByHand = false;

	// MapLibre does its heavy work in a background thread (a "web worker").
	// This tells it where Vite put that file.
	setWorkerUrl(workerUrl);

	/** Picks a zoom level that makes the whole globe fit the screen. */
	function zoomToFit() {
		const smallestSide = Math.min(container.clientWidth, container.clientHeight);
		// At zoom 0 the globe is about 163 pixels wide, and each zoom level doubles it.
		return Math.log2((smallestSide * 0.85) / 163);
	}

	/** Flies to a place, leaving it visible beside the panel that is about to open. */
	function flyBesidePanel(map: Map, { lat, lng }: Location, zoom: number) {
		isZoomedIn = true;
		// The panel is on the right on big screens and at the bottom on phones.
		const isPhone = window.matchMedia('(max-width: 700px)').matches;
		const panelWidth = parseInt(getComputedStyle(container).getPropertyValue('--panel-width'));
		const offset: [number, number] = isPhone ? [0, -container.clientHeight * 0.25] : [-panelWidth / 2, 0];
		map.flyTo({ center: [lng, lat], zoom, offset, duration: 2500 });
	}

	onMount(() => {
		let newMap: Map;
		try {
			newMap = new Map({
				container,
				style: 'https://tiles.openfreemap.org/styles/liberty',
				center: [-30, 20],
				zoom: zoomToFit(),
				attributionControl: false
			});
		} catch (error) {
			console.error(error);
			errorMessage = 'This browser can’t show the 3D globe. Please try a recent version of Chrome, Edge or Safari.';
			return;
		}

		newMap.addControl(new AttributionControl({ compact: true }), 'bottom-left');
		newMap.addControl(new NavigationControl({ visualizePitch: true }), 'top-left');
		newMap.on('style.load', () => {
			newMap.setProjection({ type: 'globe' });
			map = newMap; // Pins are added only now, once the globe is ready.
		});
		newMap.on('click', (event) => {
			if (!placing) return;
			// A tap in space snaps to the globe's edge. If the spot moved, the tap missed the globe.
			if (newMap.project(event.lngLat).dist(event.point) > 5) return;
			const { lat, lng } = event.lngLat.wrap();
			movedByHand = true;
			onplace({ lat, lng });
		});

		return () => newMap.remove();
	});

	// An $effect re-runs whenever the values it uses change. Here: redraw markers when `pins` changes.
	$effect(() => {
		if (!map) return;
		const currentMap = map;

		const markers = pins.map((pin) => {
			const element = document.createElement('button');
			element.type = 'button';
			element.className = 'pin';
			element.dataset.pinId = pin.id;
			element.setAttribute('aria-label', pin.title);
			element.addEventListener('click', (event) => {
				event.stopPropagation();
				onselect(pin);
			});

			// opacityWhenCovered hides pins that are on the far side of the globe.
			return new Marker({ element, anchor: 'bottom', opacityWhenCovered: '0' })
				.setLngLat([pin.lng, pin.lat])
				.addTo(currentMap);
		});

		return () => markers.forEach((marker) => marker.remove());
	});

	// Highlight the selected pin and fly to it.
	$effect(() => {
		if (!map) return;

		for (const element of container.querySelectorAll<HTMLElement>('.pin:not(.draft)')) {
			element.classList.toggle('selected', element.dataset.pinId === selectedId);
		}

		const pin = pins.find((p) => p.id === selectedId);
		if (!pin) {
			// The memory was closed, so zoom back out to the whole globe.
			// (But stay put if a pin is being added or edited.)
			if (draft) return;
			if (isZoomedIn) map.easeTo({ zoom: zoomToFit(), duration: 1500 });
			isZoomedIn = false;
			return;
		}
		flyBesidePanel(map, pin, 5);
	});

	// Show the draggable gold pin while someone is adding or editing a memory.
	$effect(() => {
		if (!map) return;
		if (!draft) {
			draftMarker?.remove();
			draftMarker = undefined;
			return;
		}
		// A place read from a photo is exact, so zoom in closer to check it.
		const zoom = Math.max(map.getZoom(), movedByHand ? 5 : 10);
		if (draftMarker) {
			draftMarker.setLngLat(draft);
			if (!movedByHand) flyBesidePanel(map, draft, zoom);
			movedByHand = false;
			return;
		}

		const element = document.createElement('div');
		element.className = 'pin selected draft';
		const marker = new Marker({ element, anchor: 'bottom', draggable: true })
			.setLngLat(draft)
			.addTo(map);
		marker.on('dragend', () => {
			const { lat, lng } = marker.getLngLat().wrap();
			movedByHand = true;
			onplace({ lat, lng });
		});
		draftMarker = marker;
		flyBesidePanel(map, draft, zoom);
		movedByHand = false;
	});
</script>

<div class="globe" class:placing bind:this={container}></div>
{#if errorMessage}
	<p class="error" role="alert">{errorMessage}</p>
{/if}

<style>
	.globe {
		position: absolute;
		inset: 0;
	}

	.globe.placing :global(.maplibregl-canvas-container) {
		cursor: crosshair;
	}

	.error {
		position: absolute;
		inset: 40% 24px auto;
		text-align: center;
		color: #fff;
	}

	/* MapLibre creates these elements, not Svelte, so the styles must be :global. */
	.globe :global(.pin) {
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
	}

	/* MapLibre makes far-side pins invisible. This also stops them from being clicked. */
	.globe :global(.pin[style*='opacity: 0;']) {
		visibility: hidden;
	}

	.globe :global(.pin::before) {
		content: '';
		position: absolute;
		left: 10px;
		bottom: 5px;
		width: 24px;
		height: 24px;
		box-sizing: border-box;
		border: 3px solid #fff;
		border-radius: 50% 50% 50% 0;
		background: #c8402f;
		box-shadow: -2px 2px 5px rgb(0 0 0 / 40%);
		transform: rotate(-45deg);
		transform-origin: center;
		transition: scale 0.2s;
	}

	.globe :global(.pin:hover::before),
	.globe :global(.pin.selected::before) {
		scale: 1.3;
	}

	.globe :global(.pin.selected::before) {
		background: #e79a1c;
	}

	.globe :global(.pin.draft) {
		cursor: grab;
	}

	.globe :global(.pin:focus-visible) {
		outline: 3px solid #e79a1c;
		border-radius: 8px;
	}

	/* Bigger pins on TVs. */
	@media (min-width: 1600px) {
		.globe :global(.pin) {
			width: 66px;
			height: 66px;
		}

		.globe :global(.pin::before) {
			left: 15px;
			bottom: 8px;
			width: 36px;
			height: 36px;
		}
	}

	/* Phones: pinch to zoom and twist to turn, so the + and − buttons aren't needed. */
	@media (max-width: 700px) {
		.globe :global(.maplibregl-ctrl-top-left) {
			display: none;
		}
	}
</style>

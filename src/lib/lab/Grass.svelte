<script lang="ts">
	// Grass along the foot of the homepage, and what counting it asks (grass.ts draws it).
	import { onMount } from 'svelte';
	import { isNight } from './daylight';
	import { mountGrass, type Meadow } from './grass';
	import MeadowSky from './MeadowSky.svelte';

	const STORE = 'grass-blades';
	const AFTER = 1500; // ms the grass waits while the cell grows in; a seed needs it at once
	const LINGER = 2600; // ms the words stay once the pointer has left
	let { arriving }: { arriving: boolean } = $props();
	let canvas: HTMLCanvasElement;
	let grass: ReturnType<typeof mountGrass> | undefined;
	let counted = $state(0);
	let total = $state(0);
	let ending = $state.raw<Meadow>();
	let replay = $state<HTMLButtonElement>();
	let near = $state(false);
	let leaving = 0;

	const show = (on: boolean) => {
		clearTimeout(leaving);
		if (on) near = true;
		else leaving = window.setTimeout(() => (near = false), LINGER);
	};

	onMount(() => {
		let blades: Set<number>;
		try {
			blades = new Set(JSON.parse(localStorage.getItem(STORE) ?? '[]'));
		} catch {
			// Storage may be blocked or the saved count unreadable.
			blades = new Set();
		}
		grass = mountGrass(
			canvas.parentElement!,
			canvas,
			blades,
			arriving ? (isNight() ? 0 : AFTER) : null,
			(n, of) => {
				if (n !== counted) {
					try {
						localStorage.setItem(STORE, JSON.stringify([...blades]));
					} catch {
						// Keep counting in memory when storage is unavailable or full.
					}
				}
				counted = n;
				total = of;
			},
			show,
			(meadow) => (ending = meadow)
		);
		return () => {
			clearTimeout(leaving);
			grass?.destroy();
		};
	});
</script>

<canvas class="grass" bind:this={canvas} aria-hidden="true"></canvas>
{#if total}
	<!-- svelte-ignore a11y_no_static_element_interactions (keeps the words up while they are read) -->
	<div
		class="count"
		class:near
		onpointerenter={() => show(true)}
		onpointerleave={() => show(false)}
	>
		<p>
			{#if counted === total}
				That’s all {total} blades.
				<button type="button" bind:this={replay} onclick={() => grass?.finish()}>See the stars</button>
			{:else if counted}
				{counted} of {total} blades counted.
				<a href="/philosophy#good-life">Is this a good life?</a>
			{:else}
				John Rawls imagined a man who spends his life counting blades of grass.
			{/if}
		</p>
		{#if counted < total}
			<button class="next" type="button" onclick={() => grass?.next()}>Count a blade</button>
		{/if}
	</div>
{/if}
{#if ending}
	<MeadowSky
		meadow={ending}
		dismiss={() => {
			ending = undefined;
			replay?.focus({ preventScroll: true });
		}}
	/>
{/if}

<style>
	.grass {
		position: absolute;
		left: 0;
		bottom: 0;
		width: 100%;
		height: 124px;
		pointer-events: none;
		mix-blend-mode: var(--ink-blend);
	}
	/* In the gap between the columns, over the grass, while the pointer or focus is there. */
	.count {
		position: absolute;
		z-index: 1;
		left: 50%;
		bottom: 92px;
		width: max-content;
		max-width: min(17rem, 21vw);
		padding: 0.4em 0.7em;
		transform: translate(-50%, 6px);
		background: var(--paper);
		box-shadow: 0 0 14px 10px var(--paper);
		color: var(--ink);
		font: 400 0.9375rem / 1.45 var(--font-body);
		text-align: center;
		text-wrap: balance;
		opacity: 0;
		pointer-events: none;
		transition:
			opacity 260ms ease-out,
			transform 260ms var(--ease-out);
	}
	.count.near,
	.count:focus-within {
		opacity: 1;
		transform: translate(-50%, 0);
		pointer-events: auto;
	}
	a, button:not(.next) {
		color: var(--blue);
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.22em;
	}
	/* Pointers count in the grass itself; this is for the keyboard. */
	.next {
		position: absolute;
		left: 50%;
		top: 100%;
		transform: translateX(-50%);
		white-space: nowrap;
		color: var(--blue);
	}
	.next:not(:focus-visible) {
		clip-path: inset(50%);
	}
	.next:focus-visible {
		padding: 0 0.4em;
		background: var(--paper);
	}
	/* At night the tree has the gap, so they stand under the bio. */
	@media (min-width: 761px) {
		:global(:root[data-night]) .count {
			left: 22%;
		}
	}
	/* Phones: the grass is the end of the page, with the words standing over it. */
	@media (max-width: 760px) {
		.count {
			bottom: 104px;
			max-width: 19rem;
			padding: 0;
			opacity: 1;
			transform: translate(-50%, 0);
			pointer-events: auto;
			background: none;
			box-shadow: none;
			color: var(--muted);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.count {
			transition: none;
		}
	}
</style>

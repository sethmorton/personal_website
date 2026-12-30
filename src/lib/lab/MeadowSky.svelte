<script lang="ts">
	import { onMount } from 'svelte';
	import { grain, seeded } from './plateInk';
	import type { Meadow } from './grass';

	let { meadow, dismiss }: { meadow: Meadow; dismiss: () => void } = $props();
	let sky: HTMLDialogElement;
	let planet: HTMLCanvasElement;
	const rand = seeded(1971);
	const { blades, width } = meadow;
	const stars = blades.map(({ x, tall, lean, bow }) => ({
		x: Math.max(3, Math.min(width - 3, x + lean)),
		y: 3 + rand() * 81,
		tall,
		blade: `M${x - 1.3} 101 Q${x + bow} ${100 - tall * 0.58} ${x + lean} ${100 - tall} Q${x + bow + 2.6} ${100 - tall * 0.58} ${x + 1.3} 101`,
		light: rand(),
		delay: rand() * 0.65
	}));

	onMount(() => {
		if (typeof sky.showModal === 'function') sky.showModal();
		else sky.setAttribute('open', '');
		sky.focus();
		const g = planet.getContext('2d')!;
		g.translate(360, 200);
		g.scale(3, 3);
		g.rotate(-0.32);
		const ring = (side: number) => {
			for (let i = 0; i < 3800; i++) {
				const a = side * rand() * Math.PI;
				const r = 61 + rand() * 46;
				if (r > 88 && r < 94) continue;
				g.fillStyle = i % 3 ? '#f0b954' : '#fff2ce';
				g.globalAlpha = r < 70 || r > 94 ? 0.38 : 0.85;
				grain(g, r * Math.cos(a), r * Math.sin(a) * 0.18, rand() * 0.64);
			}
		};
		ring(-1);
		g.globalAlpha = 1;
		g.fillStyle = '#0c1a2c';
		grain(g, 0, 0, 49);
		for (let i = 0; i < 13500; i++) {
			const x = rand() * 2 - 1, y = rand() * 2 - 1;
			const z = 1 - x * x - y * y;
			if (z < 0) continue;
			const light = Math.max(0, -0.75 * x - 0.6 * y - 0.28 * Math.sqrt(z));
			g.fillStyle = light > 0.55 ? '#fff2ce' : '#93c6dc';
			g.globalAlpha = (0.14 + light) * (0.72 + 0.28 * Math.sin(39 * y + 4 * z));
			grain(g, x * 49, y * 49, 0.22 + rand() * 0.58);
		}
		ring(1);
	});
</script>

<dialog class="meadow-sky" bind:this={sky} aria-labelledby="life-question" aria-describedby="blade-total" onclose={dismiss}>
	<svg class="stars" aria-hidden="true">
		{#each stars as star}
			<circle cx="{100 * star.x / width}%" cy="{star.y}%" r={0.6 + star.light ** 4 * 1.5}
				opacity={0.35 + 0.65 * star.light} style:--delay="{star.delay}s"
				style:--rise="calc({100 - star.y}dvh - {star.tall}px)" />
		{/each}
	</svg>
	<svg class="grass" aria-hidden="true" viewBox="0 0 {width} 100" preserveAspectRatio="none">
		<path d={stars.map((s) => s.blade).join('')} />
	</svg>
	<div class="story">
		<canvas bind:this={planet} width="720" height="400" aria-hidden="true"></canvas>
		<p id="blade-total">You counted all {stars.length} blades of grass.</p>
		<h2 id="life-question">Was it a <em>good</em> life?</h2>
		<a href="/philosophy#good-life">Why I ask <span aria-hidden="true">→</span></a>
	</div>
	<button type="button" aria-label="Back to the grass" onclick={dismiss}>
		<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
			<path d="M4 4L20 20M20 4L4 20" stroke="currentColor" stroke-width="1.5" />
		</svg>
	</button>
</dialog>

<style>
	:global(html:has(.meadow-sky[open])) { overflow: hidden; }
	dialog {
		--blue: #93c6dc;
		position: fixed;
		inset: 0;
		z-index: 2;
		width: 100%;
		height: 100%;
		height: 100dvh;
		max-width: none;
		max-height: none;
		margin: 0;
		border: 0;
		padding: 0;
		background: #0c1a2c;
		color: #f7f4ec;
		cursor: auto;
	}
	dialog[open] { display: grid; place-items: center; }
	dialog::backdrop { background: transparent; }
	.stars, .grass {
		position: absolute;
		bottom: 0;
		width: 100%;
		pointer-events: none;
	}
	.stars { height: 100%; fill: #ffdc8c; }
	.grass { height: 100px; fill: #f0b954; }
	.story {
		position: relative;
		text-align: center;
		padding: 2rem 1rem 4rem;
		background: radial-gradient(ellipse, #0c1a2c 42%, transparent 72%);
	}
	canvas { width: min(52vw, 32vh, 19rem); width: min(52vw, 32dvh, 19rem); margin: 0 auto 1.5rem; }
	p { font-size: clamp(1rem, 1.6vw, 1.25rem); color: #f3e7c3; }
	h2 {
		margin: 0.55rem 0 1.5rem;
		font: 400 clamp(2.25rem, 7vw, 5rem) / 1.1 var(--font-display);
		letter-spacing: -0.045em;
		text-wrap: balance;
	}
	em { color: #ffdc8c; }
	.story a { display: inline-block; padding: 0.65rem; text-underline-offset: 0.25em; }
	.story a:hover { text-decoration: underline; }
	button { position: absolute; top: 1rem; right: 1rem; padding: 12px; }
	button:hover { color: #ffdc8c; }
	@media (prefers-reduced-motion: no-preference) {
		dialog[open] { animation: appear 400ms ease-out; }
		circle { animation: rise 1.8s var(--ease-out) var(--delay) backwards; }
		.story { animation: appear 1.1s 0.65s both; }
	}
	@keyframes rise { from { transform: translateY(var(--rise)); } }
	@keyframes appear { from { opacity: 0; } }
</style>

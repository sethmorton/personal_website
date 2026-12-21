<script lang="ts">
	import { onMount } from 'svelte';
	import { fibre, grain, mountPlate, seeded, stroke } from './plateInk';

	let canvas: HTMLCanvasElement;
	onMount(() => {
		const rand = seeded(1899);
		// Each blade folds along a darker rib. The two margins meet again at its tip.
		const blades = [
			[45, 15, 93, -10], [46, 17, 46, 3], [49, 30, 21, 9],
			[50, 58, 6, -6], [52, 82, 32, -14], [54, 98, 78, -6], [47, 63, 55, -3]
		].flatMap(([base, x, y, bow]) =>
			[-1, 0, 1].map((side) => fibre(rand, 62, (t) => [
				base + (x - base) * t + (bow + 2.2 * side) * Math.sin(Math.PI * t),
				125 + (y - 125) * t - 11 * Math.sin(Math.PI * t)
			], side ? 0.8 : 1.8))
		);
		const roots = Array.from({ length: 13 }, () => {
			const spread = (rand() - 0.5) * 57, length = 6 + rand() * 18;
			return fibre(rand, 14, (t) => [49 + t * spread, 123 + t * length], 1.05);
		});
		const soil = Array.from({ length: 48 }, () => [
			49 + (rand() - rand()) * 42, 125 + (rand() - rand()) * 9, 0.32 + rand() * 0.93
		]);
		return mountPlate(canvas, 104, 152, (ctx, { blue, ink }) => {
			for (const root of roots) stroke(ctx, root, ink, 0.45);
			blades.forEach((line, i) => stroke(ctx, line, blue, i % 3 === 1 ? 0.77 : 0.38));
			ctx.fillStyle = ink;
			ctx.globalAlpha = 0.45;
			for (const [x, y, radius] of soil) grain(ctx, x, y, radius);
			return false;
		}).destroy;
	});
</script>

<canvas bind:this={canvas} aria-hidden="true"></canvas>

<style>
	canvas {
		float: right;
		width: clamp(56px, 15vw, 84px);
		aspect-ratio: 104 / 152;
		margin: 0.25rem 0 0.5rem 1.2rem;
		mix-blend-mode: darken;
	}
	@media (min-width: 960px) {
		canvas {
			position: absolute;
			top: 0;
			left: calc(100% + 1rem);
		}
	}
</style>

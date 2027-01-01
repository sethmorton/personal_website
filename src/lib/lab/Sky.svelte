<script lang="ts">
	// The homepage's sky: a few stars at night, and the moon or the sun, pressed to change
	// between them (daylight.ts). Stippled, like the cell. Then a seed crosses it (flight.ts).
	import { turn } from './daylight';
	import { seeded } from './plateInk';

	const spiral = (n: number, step: number) =>
		Array.from({ length: n }, (_, i) => {
			const r = step * Math.sqrt(i + 0.5),
				a = i * 2.39996;
			return [r * Math.cos(a), r * Math.sin(a)];
		});
	/** Round-capped strokes of no length. */
	const dots = (at: number[][]) =>
		at.map(([x, y]) => `M${x.toFixed(1)} ${y.toFixed(1)}h0`).join('');
	const moon = dots(spiral(330, 1.1).filter(([x, y]) => Math.hypot(x + 9, y + 6) > 18.5));
	const sun = dots([
		...spiral(48, 1.35),
		...Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6).flatMap((a, i) =>
			(i % 2 ? [13.5] : [13.5, 17]).map((r) => [r * Math.cos(a), r * Math.sin(a)])
		)
	]);

	const rand = seeded(7);
	// Percent of the page, clear of its two columns of words.
	const stars = Array.from({ length: 110 }, () => [
		rand() * 100,
		rand() ** 1.3 * 88,
		rand()
	]).filter(([x, y]) => y < 6 || ((x < 3 || x > 39) && (x < 58 || x > 96)));
</script>

<svg class="stars" aria-hidden="true">
	{#each stars as [x, y, v]}
		<circle
			cx="{x.toFixed(2)}%"
			cy="{y.toFixed(2)}%"
			r={(0.5 + 0.7 * v ** 3).toFixed(2)}
			opacity={(0.25 + 0.6 * v).toFixed(2)}
		/>
	{/each}
</svg>
<button type="button" class="orb" onclick={turn}>
	<svg class="moon" viewBox="-24 -24 48 48" aria-hidden="true"><path d={moon} /></svg>
	<span class="moon sr-only">Turn night to day</span>
	<svg class="sun" viewBox="-24 -24 48 48" aria-hidden="true"><path d={sun} /></svg>
	<span class="sun sr-only">Turn day to night</span>
</button>
<div class="flight" data-flight aria-hidden="true">
	<svg viewBox="-20 -34 40 40"><use href="#wind-seed" x="-20" y="-34" width="40" height="40" /></svg
	>
</div>

<style>
	.flight {
		position: absolute;
		inset: 0 0 auto;
		height: 100svh;
		z-index: 10;
		pointer-events: none;
	}
	/* Its grain is at the top left corner, and it turns about it. */
	.flight svg {
		width: 52px;
		height: 52px;
		margin: -44.2px 0 0 -26px;
		transform-origin: 50% 85%;
		overflow: visible;
		opacity: 0;
	}
	.stars {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		fill: var(--ink);
		pointer-events: none;
	}
	:global(:root:not([data-night])) :is(.stars, .moon),
	:global(:root[data-night]) .sun {
		display: none;
	}
	/* In the gap between the columns, level with the name. */
	button {
		position: absolute;
		z-index: 1;
		left: 47.5%;
		top: calc(9% + clamp(24px, 2.1vw, 80px));
		width: clamp(44px, 3.2vw, 110px);
		aspect-ratio: 1;
		margin: calc(clamp(44px, 3.2vw, 110px) / -2);
		border-radius: 50%;
		color: var(--gold);
		touch-action: manipulation;
	}
	button svg {
		width: 100%;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.7;
		stroke-linecap: round;
		transition:
			rotate 600ms var(--ease-out),
			scale 160ms var(--ease-out);
	}
	button:active svg {
		scale: 0.9;
	}
	button .moon {
		color: #f3e7c3;
	}
	@media (hover: hover) {
		button:hover .sun {
			rotate: 30deg;
		}
		button:hover .moon {
			rotate: -12deg;
		}
	}
	@media (scripting: none) {
		button {
			display: none;
		}
	}
	@media (max-width: 760px) {
		.stars {
			height: min(72vw, 432px);
		}
		/* At the end of the row of links, clear of the name and the photo. */
		button {
			grid-area: intro;
			left: auto;
			right: calc(var(--gutter) - 8px);
			top: min(72vw, 432px);
			width: 44px;
			padding: 5px;
			margin: 0;
		}
		:global(:root:not([data-night])) button {
			top: min(83.6vw, 502px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		button svg {
			transition: none;
		}
	}
</style>

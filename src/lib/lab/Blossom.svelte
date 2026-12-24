<script lang="ts">
	// What opens at an essay's dot at night, when the tree's limb has reached it: petals round a
	// still middle, one after another, each with its tip trailing behind its base. It stands
	// 20px left of the title, level with its first line, on the terminal of the ink (fit.ts).
	const whorl = (n: number, from: number, long: number, wide: number, first: number) =>
		Array.from({ length: n }, (_, i) => {
			const odd = Math.sin(i * 2.4 + from); // no two alike, but the same every time
			return {
				at: ((from + ((i + 0.16 * odd) * 360) / n + 180) % 360) - 180,
				long: long * (1 + 0.1 * Math.sin(i * 4.1 + from)),
				wide,
				late: first + i
			};
		});
	const petals = [...whorl(9, 8, 16, 3.1, 0), ...whorl(6, 30, 10.5, 2.5, 7)];
	/** A petal pointing up from the middle, its tip a little to one side. */
	const petal = (l: number, w: number) =>
		`M0-1C${-w * 0.7} ${-l * 0.3} ${-w * 1.25} ${-l * 0.72} ${w * 0.3} ${-l} ${w * 1.15} ${-l * 0.68} ${w * 0.7} ${-l * 0.3} 0-1Z`;
	const rib = (l: number, w: number) => `M0-1Q${-w * 0.25} ${-l * 0.5} ${w * 0.12} ${-l * 0.82}`;
</script>

<svg class="blossom" viewBox="-20 -20 40 40" aria-hidden="true">
	{#each petals as { at, long, wide, late }, i}
		<g class:inner={i > 8} style:--at="{at.toFixed(1)}deg" style:--late="{late * 42}ms">
			<g class="petal"><path d={petal(long, wide)} /><path class="rib" d={rib(long, wide)} /></g>
		</g>
	{/each}
	<circle r="1.7" />
</svg>

<style>
	.blossom {
		position: absolute;
		left: -40px;
		top: calc(0.625 * var(--title) - 20px);
		width: 40px;
		height: 40px;
		overflow: visible;
		pointer-events: none;
		scale: calc(1 + 0.14 * var(--lit, 0));
	}
	:global(:root:not([data-night])) .blossom {
		display: none;
	}
	/* It takes the place of the day's ring. */
	:global(:root[data-night] .essay-title)::before {
		display: none;
	}
	g {
		transform: rotate(var(--at));
		transition: transform 560ms var(--ease-out) var(--late);
	}
	.petal {
		transform: none;
		fill: color-mix(in srgb, var(--gold) 70%, transparent);
		transition:
			transform 720ms cubic-bezier(0.3, 1.25, 0.5, 1) calc(var(--late) + 70ms),
			opacity 160ms ease-out var(--late);
	}
	.inner .petal {
		fill: var(--gold);
	}
	.rib {
		fill: none;
		stroke: #ffe3a3;
		stroke-width: 0.55;
		stroke-linecap: round;
	}
	circle {
		fill: #fff0c2;
		transition: scale 300ms var(--ease-out);
	}
	/* Shut: on arrival until its limb is there, and while its branch is away (nerve.ts). */
	:global(:is(.arriving li:not(.here), li.away)) g {
		transform: rotate(calc(var(--at) * 0.3));
		transition: none;
	}
	:global(:is(.arriving li:not(.here), li.away)) .petal {
		transform: scale(0.45, 0.3) skewX(38deg);
		opacity: 0;
		transition: none;
	}
	:global(:is(.arriving li:not(.here), li.away)) circle {
		scale: 0;
		transition: none;
	}
	@media (scripting: none), (prefers-reduced-motion: reduce) {
		:is(g, .petal, circle) {
			transition: none;
		}
	}
</style>

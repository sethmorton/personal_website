<!-- At night the page arrives with a seed: from the first paint on it comes down between the
     columns, and it lies in the grass until the tree grows out of it (LAND in grow.ts). The tree
     has its soma here whenever it is drawn (fit.ts). -->
<span class="seed" data-seed aria-hidden="true">
	<svg viewBox="-20 -34 40 40">
		<path
			class="floss"
			d="M0-6V-1M0-6L-11-17M0-6L-7.5-21M0-6L-2.8-23.5M0-6L2.8-23.5M0-6L7.5-21M0-6L11-17"
		/>
		<path class="tufts" d="M-11-17h0M-7.5-21h0M-2.8-23.5h0M2.8-23.5h0M7.5-21h0M11-17h0" />
		<path class="grain" d="M0-2.6C2.4-.8 2.3 2.6 0 4.6-2.3 2.6-2.4-.8 0-2.6Z" />
	</svg>
</span>

<style>
	.seed {
		--drop: -46svh;
		--drift: 34px;
		position: absolute;
		left: 47.5%;
		bottom: 92px;
		width: 0;
		height: 0;
	}
	svg {
		display: block;
		position: absolute;
		width: 52px;
		height: 52px;
		translate: -50% -85%;
		overflow: visible;
		visibility: hidden;
		fill: none;
		stroke: var(--gold);
		stroke-width: 0.8;
		stroke-linecap: round;
	}
	.tufts {
		stroke-width: 2.4;
	}
	.grain {
		fill: var(--gold);
	}
	@media (max-width: 760px) {
		.seed {
			--drop: -52vw;
			--drift: 16px;
			grid-area: intro;
			left: 75%;
			top: min(59vw, 354px);
			bottom: auto;
		}
	}
	@media (scripting: enabled) and (prefers-reduced-motion: no-preference) {
		:global(:root[data-night] .arriving) svg {
			visibility: visible;
			transform-origin: 50% 85%;
			animation:
				fall 640ms cubic-bezier(0.35, 0.1, 0.6, 1) backwards,
				swing 640ms ease-out backwards;
		}
		:global(:root[data-night] .arriving) :is(.floss, .tufts) {
			animation: floss 420ms ease-in 560ms forwards;
		}
		:global(.arriving:has(.ink[data-painted])) .grain {
			opacity: 0;
			transition: opacity 500ms 700ms;
		}
	}
	@keyframes fall {
		from {
			opacity: 0;
			transform: translate(var(--drift), var(--drop));
		}
		30% {
			opacity: 1;
		}
	}
	@keyframes swing {
		from {
			rotate: 20deg;
		}
		45% {
			rotate: -14deg;
		}
		80% {
			rotate: 6deg;
		}
	}
	@keyframes floss {
		to {
			opacity: 0;
			transform: scale(1.25, 0.5);
		}
	}
</style>

<!-- At night the page arrives with a seed: from the first paint on it drifts down between the
     columns, to and fro, and beds into the grass; its floss blows off and the tree grows out of
     it (LAND in grow.ts). The tree has its soma here whenever it is drawn (fit.ts).
     `#wind-seed` is the same seed for use elsewhere (Sky.svelte), its grain at 0 0. -->
<span class="seed" data-seed aria-hidden="true">
	<span class="fall">
		<svg viewBox="-20 -34 40 40">
			<symbol id="wind-seed" viewBox="-20 -34 40 40" overflow="visible">
				<g id="wind-floss" fill="none" stroke="var(--charge)" stroke-linecap="round">
					<path
						stroke-width="0.8"
						d="M0-6V-1M0-6L-11-17M0-6L-7.5-21M0-6L-2.8-23.5M0-6L2.8-23.5M0-6L7.5-21M0-6L11-17"
					/>
					<path
						stroke-width="2.4"
						d="M-11-17h0M-7.5-21h0M-2.8-23.5h0M2.8-23.5h0M7.5-21h0M11-17h0"
					/>
				</g>
				<path
					id="wind-grain"
					fill="var(--charge)"
					stroke="var(--charge)"
					stroke-width="0.8"
					d="M0-2.6C2.4-.8 2.3 2.6 0 4.6-2.3 2.6-2.4-.8 0-2.6Z"
				/>
			</symbol>
			<use class="floss" href="#wind-floss" />
			<use class="grain" href="#wind-grain" />
		</svg>
	</span>
</span>

<style>
	/* --drift: how far it swings to a side, within the gap between the columns. */
	.seed {
		--drop: -52svh;
		--drift: 6cqw;
		position: absolute;
		left: 47.5%;
		bottom: 92px;
		width: 0;
		height: 0;
		pointer-events: none;
	}
	.fall {
		position: absolute;
	}
	svg {
		display: block;
		position: absolute;
		width: 52px;
		height: 52px;
		translate: -50% -85%;
		transform-origin: 50% 85%;
		overflow: visible;
		visibility: hidden;
	}
	@media (min-width: 761px) and (max-width: 980px), (min-width: 761px) and (max-height: 690px) {
		.seed {
			--drift: 3cqw;
		}
	}
	@media (max-width: 760px) {
		.seed {
			--drop: max(-46vw, -276px);
			--drift: 22px;
			grid-area: intro;
			left: 75%;
			top: min(59vw, 354px);
			bottom: auto;
		}
	}
	@media (scripting: enabled) and (prefers-reduced-motion: no-preference) {
		:global(:root[data-night] .arriving) .fall {
			animation: fall 2200ms backwards;
		}
		:global(:root[data-night] .arriving) svg {
			visibility: visible;
			animation: drift 2200ms cubic-bezier(0.37, 0, 0.63, 1) backwards;
		}
		:global(:root[data-night] .arriving) .floss {
			animation: shed 640ms cubic-bezier(0.4, 0, 0.8, 0.7) 1940ms forwards;
		}
		/* The grain lies there until it has landed and the ink is there to grow over it. */
		:global(:root[data-night] .arriving) .grain {
			animation: lie 2700ms;
		}
		:global(.arriving:has(.ink[data-painted])) .grain {
			opacity: 0;
			transition: opacity 400ms;
		}
		/* No seed falls onto a tree that is whole already (inkNeurons.ts). */
		:global(.arriving:has(.ink:is([data-painted=''], [data-painted='grown']))) .seed {
			opacity: 0;
			transition: opacity 200ms;
		}
	}
	/* It hangs at the end of each swing and drops through the middle; the last step presses it in. */
	@keyframes fall {
		0% {
			opacity: 0;
			transform: translateY(var(--drop));
			animation-timing-function: cubic-bezier(0.4, 0.2, 0.6, 0.8);
		}
		12% {
			opacity: 1;
		}
		25% {
			transform: translateY(calc(0.7 * var(--drop)));
			animation-timing-function: cubic-bezier(0.4, 0.2, 0.6, 0.8);
		}
		53% {
			transform: translateY(calc(0.36 * var(--drop)));
			animation-timing-function: cubic-bezier(0.4, 0.2, 0.6, 0.8);
		}
		75% {
			transform: translateY(calc(0.1 * var(--drop)));
			animation-timing-function: cubic-bezier(0.45, 0.35, 0.7, 0.9);
		}
		88% {
			transform: translateY(-7px);
			animation-timing-function: cubic-bezier(0.5, 0, 0.4, 1);
		}
		100% {
			transform: translateY(0);
		}
	}
	@keyframes drift {
		0% {
			translate: calc(-50% + 0.45 * var(--drift)) -85%;
			rotate: -8deg;
		}
		25% {
			translate: calc(-50% - var(--drift)) -85%;
			rotate: 15deg;
		}
		53% {
			translate: calc(-50% + 0.7 * var(--drift)) -85%;
			rotate: -11deg;
		}
		75% {
			translate: calc(-50% - 0.3 * var(--drift)) -85%;
			rotate: 6deg;
		}
		88%,
		100% {
			translate: -50% -85%;
			rotate: 0deg;
		}
	}
	@keyframes shed {
		to {
			opacity: 0;
			transform: translate(16px, -11px) rotate(34deg);
		}
	}
	/* From 85% on it turns into whatever the rules above say. */
	@keyframes lie {
		0%,
		85% {
			opacity: 1;
		}
	}
</style>

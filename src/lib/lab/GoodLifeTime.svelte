<script lang="ts">
	const HORIZON = 144;
	const FORK = 40;
	const END_STATUS = 80;
	const X0 = 10;
	const X1 = 590;
	const Y_BASE = 244;
	const TICKS = [0, 30, 60, 80, 120];

	let age = $state(128);

	const x = (t: number) => X0 + ((X1 - X0) * t) / HORIZON;
	const extended = (t: number) => 20 + 216 * Math.exp(-((t / 45) ** 1.43));

	const drop = Y_BASE - extended(END_STATUS);
	const status = (t: number) => {
		const u = Math.max(0, t - FORK) / (END_STATUS - FORK);
		return extended(t) + drop * u ** 2.5;
	};

	const sample = (t0: number, t1: number, fn: (t: number) => number, steps: number) => {
		const pts: string[] = [];
		for (let i = 0; i <= steps; i++) {
			const t = t0 + ((t1 - t0) * i) / steps;
			pts.push(`${x(t).toFixed(1)},${fn(t).toFixed(1)}`);
		}
		return pts;
	};

	const extendedPts = sample(0, HORIZON, extended, 120);
	const statusPts = sample(0, END_STATUS, status, 90);
	const statusDropPts = sample(FORK, END_STATUS, status, 60);

	const extendedLine = `M ${extendedPts.join(' L ')}`;
	const statusLine = `M ${statusDropPts.join(' L ')}`;

	const statusArea = `M ${x(0).toFixed(1)},${Y_BASE} L ${statusPts.join(' L ')} L ${x(END_STATUS).toFixed(1)},${Y_BASE} Z`;

	const gainUpper = sample(FORK, HORIZON, extended, 96);
	const gainLower = sample(END_STATUS, FORK, status, 60);
	const gainArea = `M ${gainUpper.join(' L ')} L ${x(HORIZON).toFixed(1)},${Y_BASE} L ${x(END_STATUS).toFixed(1)},${Y_BASE} L ${gainLower.join(' L ')} Z`;

	const endY = extended(HORIZON);
	const penX = $derived(x(age));
	const penPct = $derived((age / HORIZON) * 100);
	const penTopY = $derived(extended(age));
</script>

<figure
	aria-label="Illustrative comparison of two lives. The curves diverge at age 40. The status quo ends at 80. The hatched area shows additional good life up to the selected age."
>
	<div class="plot">
		<svg viewBox="0 0 604 256" preserveAspectRatio="none" aria-hidden="true">
			<defs>
				<pattern
					id="good-life-hatch"
					width="8"
					height="8"
					patternUnits="userSpaceOnUse"
					patternTransform="rotate(-45)"
				>
					<line
						x1="0"
						y1="0"
						x2="0"
						y2="8"
						stroke="var(--blue)"
						stroke-width="0.9"
						stroke-opacity="0.24"
					/>
				</pattern>
				<clipPath id="good-life-pen-clip">
					<rect x="0" y="0" width={penX} height="256" />
				</clipPath>
			</defs>

			<path d={statusArea} fill="var(--ink)" fill-opacity="0.065" />

			<path d={gainArea} fill="var(--blue)" fill-opacity="0.045" />

			<g clip-path="url(#good-life-pen-clip)">
				<path d={gainArea} fill="var(--blue)" fill-opacity="0.13" />
				<path d={gainArea} fill="url(#good-life-hatch)" />
			</g>

			<g stroke="var(--muted)" stroke-width="1.2" fill="none" stroke-linecap="round">
				<line x1={X0} y1={Y_BASE} x2={X0} y2="10" />
				<polyline points="{X0 - 4},17 {X0},9 {X0 + 4},17" />
				<line x1={X0} y1={Y_BASE} x2="598" y2={Y_BASE} />
				<polyline points="591,{Y_BASE - 4} 599,{Y_BASE} 591,{Y_BASE + 4}" />
				{#each TICKS as tick}
					<line x1={x(tick)} y1={Y_BASE} x2={x(tick)} y2={Y_BASE + 5} />
				{/each}
			</g>

			<path d={statusLine} fill="none" stroke="var(--ink)" stroke-width="2" />
			<circle cx={x(END_STATUS)} cy={Y_BASE} r="3.4" fill="var(--ink)" />

			<path d={extendedLine} fill="none" stroke="var(--blue)" stroke-width="2.4" />
			<polyline
				points="583,{endY - 4.5} 592,{endY} 583,{endY + 4.5}"
				fill="none"
				stroke="var(--blue)"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>

			<line
				x1={penX}
				y1={penTopY}
				x2={penX}
				y2={Y_BASE}
				stroke="var(--blue)"
				stroke-width="1.2"
				stroke-opacity="0.72"
			/>
			<circle cx={penX} cy={penTopY} r="3.6" fill="var(--paper)" stroke="var(--blue)" stroke-width="1.8" />
		</svg>

		<div class="coordinates" style:--fork="{(FORK / HORIZON) * 100}%">
			<em class="vertical">Good life (t)</em>
			<span class="extended">Extended healthspan</span>
			<span class="status">Status quo</span>
			<span class="gain-label">Additional good life</span>
			{#each TICKS as tick}
				<span class="tick" style:left="{(tick / HORIZON) * 100}%">{tick}</span>
			{/each}
			<span class="age-readout" aria-hidden="true" style:left="{penPct}%" style:top="calc({(penTopY / Y_BASE) * 100}% - 1.55rem)">
				{age}
			</span>
			<input
				type="range"
				min={FORK}
				max={HORIZON}
				value={age}
				aria-label="Scrub through age in years"
				aria-valuetext="{age} years"
				oninput={(event) => {
					age = event.currentTarget.valueAsNumber;
				}}
			/>
			<span class="pen-handle" aria-hidden="true" style:left="{penPct}%"></span>
		</div>
	</div>
	<figcaption>Age (years)</figcaption>
</figure>

<style>
	figure {
		margin: 3rem 0 2.5rem;
		padding: 2.5rem 0.75rem 0 1.75rem;
		font: 400 clamp(0.79rem, 2.35vw, 0.95rem) / 1.35 var(--font-body);
	}
	.plot {
		position: relative;
		height: clamp(200px, 42vw, 256px);
	}
	svg {
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.coordinates {
		position: absolute;
		inset: 0 calc(100% * 14 / 604) calc(100% * 12 / 256) calc(100% * 10 / 604);
	}
	span,
	.vertical {
		position: absolute;
		white-space: nowrap;
	}
	.vertical {
		right: calc(100% + 0.7rem);
		top: 50%;
		transform: translateY(-50%) rotate(180deg);
		writing-mode: vertical-rl;
		color: var(--muted);
	}
	.extended {
		right: 0;
		bottom: calc(100% + 1rem);
		color: var(--blue);
		font-variation-settings: 'wght' 550;
	}
	.status,
	.gain-label {
		text-shadow: 0 0 3px var(--paper), 0 0 3px var(--paper);
	}
	.status {
		left: 29%;
		top: 72%;
		transform: translateX(-50%);
		color: var(--ink);
	}
	.gain-label {
		left: 74%;
		top: 52%;
		white-space: normal;
		width: 42%;
		text-align: center;
		text-wrap: balance;
		transform: translate(-50%, -50%);
		color: var(--blue);
		font-size: clamp(0.84rem, 2.2vw, 0.94rem);
	}
	.tick {
		top: calc(100% + 0.8rem);
		transform: translateX(-50%);
		font: 400 clamp(0.68rem, 2vw, 0.78rem) / 1.25 var(--font-code);
		color: var(--muted);
	}
	.age-readout {
		transform: translateX(-50%);
		font: 500 0.74rem / 1 var(--font-code);
		color: var(--blue);
		background: var(--paper);
		padding: 0.1rem 0.25rem;
		pointer-events: none;
	}
	figcaption {
		margin-top: 2rem;
		text-align: center;
		color: var(--muted);
	}
	input {
		position: absolute;
		top: 0;
		left: calc(var(--fork) - 12px);
		width: calc(100% - var(--fork) + 24px);
		height: calc(100% + 14px);
		margin: 0;
		opacity: 0;
		appearance: none;
		touch-action: pan-y;
		cursor: ew-resize;
	}
	input::-webkit-slider-thumb {
		appearance: none;
		width: 24px;
		height: 44px;
	}
	input::-moz-range-thumb {
		border: 0;
		width: 24px;
		height: 44px;
	}
	.pen-handle {
		bottom: 0;
		width: 14px;
		height: 14px;
		transform: translate(-50%, 50%) rotate(45deg);
		background: var(--paper);
		border: 2px solid var(--blue);
		border-radius: 2px;
		pointer-events: none;
		transition: background 0.15s ease;
	}
	input:hover + .pen-handle,
	input:active + .pen-handle {
		background: color-mix(in srgb, var(--blue) 18%, var(--paper));
	}
	input:focus-visible + .pen-handle {
		outline: 2px solid var(--blue);
		outline-offset: 3px;
	}
</style>

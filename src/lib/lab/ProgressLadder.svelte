<script lang="ts">
	const rungs = [
		{
			num: '01',
			label: 'Survival',
			note: 'Nature determines which problems we have to solve.',
			shortNote: 'nature chooses our problems',
			y: 258,
			accent: false
		},
		{
			num: '02',
			label: 'Liberation',
			note: 'Accumulated knowledge and technology free us from those constraints.',
			shortNote: 'knowledge & tech free us',
			y: 170,
			accent: false
		},
		{
			num: '03',
			label: 'Discovery',
			note: 'We choose which questions to pursue, expanding what humanity can understand and build.',
			shortNote: 'we choose what to pursue',
			y: 82,
			accent: true
		}
	];
</script>

<figure class="ladder-plate">
	<svg
		class="ladder-svg"
		viewBox="0 0 660 306"
		aria-hidden="true"
	>
		<line x1="68" y1="292" x2="68" y2="34" stroke="var(--muted)" stroke-opacity="0.55" stroke-width="1.25" />
		<line x1="308" y1="292" x2="308" y2="34" stroke="var(--muted)" stroke-opacity="0.55" stroke-width="1.25" />

		{#each rungs as r (r.num)}
			<g class:accent={r.accent}>
				<text x="52" y={r.y + 4} text-anchor="end" class="step-num">{r.num}</text>
				<line
					x1="68"
					y1={r.y}
					x2="308"
					y2={r.y}
					stroke={r.accent ? 'var(--blue)' : 'var(--ink)'}
					stroke-width="1.75"
				/>
				<text x="188" y={r.y - 11} text-anchor="middle" class="stage-name">{r.label}</text>
				<text x="188" y={r.y + 19} text-anchor="middle" class="stage-note">{r.shortNote}</text>
			</g>
		{/each}

		<g>
			<path
				d="M 332 56 C 341 56 341 79 350 82 C 341 85 341 108 332 108"
				fill="none"
				stroke="var(--blue)"
				stroke-width="1.25"
				stroke-linecap="round"
			/>
			<text x="364" y="77" class="ann-title blue">Perfectionism</text>
			<text x="364" y="97" class="ann-sub">use the freedom at step 3</text>
		</g>

		<g>
			<line
				x1="341"
				y1="272"
				x2="341"
				y2="148"
				stroke="var(--muted)"
				stroke-width="1.25"
			/>
			<polyline
				points="336.5,156 341,146 345.5,156"
				fill="none"
				stroke="var(--muted)"
				stroke-width="1.25"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
			<line x1="336" y1="272" x2="346" y2="272" stroke="var(--muted)" stroke-width="1.25" />
			<text x="364" y="209" class="ann-title">Intergenerational reciprocity</text>
			<text x="364" y="229" class="ann-sub">move humanity up the ladder</text>
		</g>
	</svg>

	<ol class="stages-list">
		{#each rungs as rung (rung.num)}
			<li class:accent={rung.accent}><strong>{rung.label}</strong> {rung.note}</li>
		{/each}
	</ol>
</figure>

<style>
	.ladder-plate {
		margin: 2rem 0;
	}
	.ladder-svg {
		display: block;
		width: 100%;
		height: auto;
		overflow: visible;
	}
	.step-num {
		font-family: var(--font-code);
		font-size: 11.5px;
		fill: var(--muted);
		letter-spacing: 0.04em;
	}
	.stage-name {
		font-family: var(--font-body);
		font-size: 17px;
		font-weight: 500;
		fill: var(--ink);
		letter-spacing: -0.01em;
	}
	.stage-note {
		font-family: var(--font-body);
		font-size: 12.5px;
		font-style: italic;
		fill: var(--muted);
	}
	.accent .stage-name,
	.accent .step-num {
		fill: var(--blue);
	}
	.ann-title {
		font-family: var(--font-body);
		font-size: 16px;
		font-weight: 500;
		fill: var(--ink);
		letter-spacing: -0.01em;
	}
	.ann-title.blue {
		fill: var(--blue);
	}
	.ann-sub {
		font-family: var(--font-body);
		font-size: 13.5px;
		font-style: italic;
		fill: var(--muted);
	}
	@media (width > 560px) {
		.stages-list {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}
	@media (width <= 560px) {
		.ladder-svg {
			display: none;
		}
		.ladder-plate .stages-list {
			display: flex;
			flex-direction: column-reverse;
			gap: 1.5rem;
			list-style: none;
			margin: 0 0 0 2rem;
			padding: 0.8rem 0;
			border-inline: 1px solid var(--rule);
			text-align: center;
			text-wrap: balance;
		}
		.stages-list li {
			position: relative;
			margin: 0;
			padding-inline: 0.8rem;
			color: var(--muted);
			font-size: 0.91rem;
			line-height: 1.45;
		}
		.stages-list strong {
			display: block;
			margin: 0 -0.8rem 0.45rem;
			padding-bottom: 0.35rem;
			border-bottom: 1.5px solid currentColor;
			font-size: 1.16rem;
			font-weight: 500;
		}
		.stages-list li::before {
			content: counter(list-item, decimal-leading-zero);
			position: absolute;
			right: calc(100% + 0.75rem);
			top: 1.6rem;
			font: 400 0.75rem / 1 var(--font-code);
		}
		.accent strong,
		.accent::before {
			color: var(--blue);
		}
	}
</style>

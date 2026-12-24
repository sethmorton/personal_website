<script lang="ts">
	// The contents of a post (its h2s, or paragraphs that are only a bold heading, which get ids
	// if they lack them), drawn in the left margin as a nerve: a bead for each section, and ink
	// that runs down the fibre as you read. At the top of the post every title shows; once you
	// are reading, only the section you are in, until you point at the nerve or tab into it.
	// A post without sections has the nerve and one bead, its end; narrow screens have the nerve
	// alone, beads on the line. Coming from the homepage, the trunk is the essay's own branch of
	// the cell (nerve.ts): while that is on its way the nerve waits, then buds its sections.
	import { onMount } from 'svelte';

	const TWIG = 24; // px from the svg's left edge to the trunk
	const HEAD = 18; // px of bare trunk above the first section
	let sections: { id: string; text: string }[] = $state([]);
	let active = $state(-1);
	let read = $state(0); // px of the fibre inked so far
	let left = $state(0);
	let width = $state(0);
	let step = $state(37); // px between sections
	let present = $state(false);
	let narrow = $state(false);

	const beads = $derived(Math.max(1, sections.length));
	const bead = $derived(narrow ? TWIG : 6); // px from the svg's left edge to the beads
	const y = (i: number) => HEAD + (i + 0.5) * step;
	const length = $derived(HEAD + beads * step);
	/** The trunk wavers down the margin to the last bead. */
	const trunk = $derived.by(() => {
		let d = `M${TWIG} 0`;
		// A long bare stretch wavers as often as one with sections does.
		const n = sections.length || 6;
		const ends = Array.from({ length: n }, (_, i) =>
			sections.length ? y(i) - 9 : ((i + 1) * (y(0) - 9)) / n
		);
		ends.forEach((to, i) => {
			const from = ends[i - 1] ?? 0,
				lean = i % 2 ? 2.4 : -2.4;
			d += `C${TWIG + lean} ${from + (to - from) / 3} ${TWIG - lean} ${to - (to - from) / 3} ${TWIG} ${to}`;
		});
		return d;
	});
	/** A bead's own fibre, off the trunk. */
	const twig = (i: number) =>
		`M${TWIG} ${y(i) - 9}` +
		(narrow ? `V${y(i)}` : `C${TWIG} ${y(i) - 2} ${TWIG - 5} ${y(i)} 6 ${y(i)}`);

	onMount(() => {
		const wide = matchMedia('(min-width: 1180px)');
		const prose = document.querySelector<HTMLElement>('.post-content');
		let heads = [...(prose?.querySelectorAll<HTMLElement>('.blog-prose h2') ?? [])];
		if (!heads.length)
			heads = [...(prose?.querySelectorAll<HTMLElement>('.blog-prose p') ?? [])].filter(
				(p) =>
					p.firstElementChild?.matches('strong') &&
					p.textContent === p.firstElementChild.textContent
			);
		for (const h of heads) {
			if (h.id) continue;
			const base = (h.textContent!.toLowerCase().match(/[a-z0-9]+/g) ?? ['section']).join('-');
			let id = base;
			for (let n = 2; document.getElementById(id); n++) id = `${base}-${n}`;
			h.id = id;
		}
		sections = heads.map((h) => ({ id: h.id, text: h.textContent!.trim().replace(/\.$/, '') }));

		// The trunk hangs under the end of "Back" where that leaves the titles room, never closer
		// than 48px to the text.
		const place = () => {
			present = !!prose;
			if (!prose) return;
			narrow = !wide.matches;
			const edge =
				prose.getBoundingClientRect().left + parseFloat(getComputedStyle(prose).paddingLeft);
			const back = document.querySelector('.post-nav .text-link')?.getBoundingClientRect().right;
			const right = back && back - 200 >= 24 && back <= edge - 48 ? back : edge - 48;
			// On narrow screens it runs down the middle of what margin there is.
			left = narrow ? 0 : Math.max(24, right - 260);
			width = narrow ? edge / 2 + 4 : right - left;
			step = Math.min(
				sections.length ? 37 : 400,
				(innerHeight - 180) / Math.max(1, sections.length)
			);
		};
		// A section begins when its heading passes the upper third of the window; the ink reaches
		// its bead just then, and runs on towards the next as you read.
		let raf = 0;
		const track = () => {
			if (raf) return;
			raf = requestAnimationFrame(() => {
				raf = 0;
				if (!prose) return;
				const line = innerHeight / 3;
				const tops = [prose, ...heads].map((h) => h.getBoundingClientRect().top);
				tops.push(prose.getBoundingClientRect().bottom - innerHeight + line);
				const at = tops.filter((t) => t <= line).length - 1; // 0: before the first section
				active = Math.min(at, heads.length) - 1;
				if (at < 0) return void (read = 0);
				const stops = [0, ...Array.from({ length: beads }, (_, i) => y(i) + 6)];
				const from = stops[Math.min(at, beads)],
					to = stops[at + 1] ?? from;
				read =
					from + ((to - from) * (line - tops[at])) / Math.max(1, (tops[at + 1] ?? line) - tops[at]);
			});
		};
		const off = new AbortController(),
			signal = off.signal;
		addEventListener('scroll', track, { passive: true, signal });
		addEventListener('resize', () => (place(), track()), { signal });
		wide.addEventListener('change', place, { signal });
		place();
		track();
		return () => {
			off.abort();
			cancelAnimationFrame(raf);
		};
	});

	const go = (e: MouseEvent, id: string) => {
		e.preventDefault();
		const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
		document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
		history.replaceState(history.state, '', `#${id}`);
	};
</script>

{#if present}
	<nav
		class="blog-toc"
		class:reading={active >= 0}
		class:narrow
		aria-label="Contents"
		aria-hidden={narrow || !sections.length}
		data-read={read}
		style:left="{left}px"
		style:width="{width}px"
		style:--step="{step}px"
	>
		{#snippet fibre()}
			<path class="trunk" d={trunk} />
			{#each { length: beads } as _, i}
				<g class="bud" style:--up={beads - 1 - i} style:transform-origin="{TWIG}px {y(i) - 9}px">
					<path d={twig(i)} />
					<circle cx={bead} cy={y(i)} r="3" />
				</g>
			{/each}
		{/snippet}
		<svg width={TWIG + 4} height={length} aria-hidden="true">{@render fibre()}</svg>
		<svg
			class="ink"
			width={TWIG + 4}
			height={length}
			style:clip-path="inset(-9px -9px {length - read}px)"
			aria-hidden="true">{@render fibre()}</svg
		>
		{#if active >= 0 && !narrow}
			<span class="here" style:top="{y(active)}px"></span>
		{/if}
		{#if !narrow}
			<ol style:padding-top="{HEAD}px">
				{#each sections as s, i (s.id)}
					<li
						class:active={i === active}
						style:--up={beads - 1 - i}
						style:--far={Math.abs(i - Math.max(0, active))}
					>
						<a
							href="#{s.id}"
							aria-current={i === active ? 'location' : undefined}
							onclick={(e) => go(e, s.id)}>{s.text}</a
						>
					</li>
				{/each}
			</ol>
		{/if}
	</nav>
{/if}

<style>
	/* Section headings stop short of the window's top edge when jumped to. */
	:global(.blog-prose h2) {
		scroll-margin-top: 32px;
	}
	.blog-toc {
		position: fixed;
		top: 92px;
		font: 400 15px / 1.3 var(--font-body);
		letter-spacing: -0.01em;
	}
	svg {
		position: absolute;
		top: 0;
		right: 0;
		overflow: visible;
		fill: color-mix(in srgb, var(--blue) 32%, var(--paper));
		stroke: color-mix(in srgb, var(--blue) 32%, var(--paper));
	}
	svg.ink {
		fill: var(--blue);
		stroke: var(--blue);
	}
	path {
		fill: none;
		stroke-width: 1.4;
		stroke-linecap: round;
	}
	circle {
		stroke: none;
	}
	.narrow {
		pointer-events: none;
	}
	/* Words the travelling branch would cross wait until it has passed them, and the essay being
	   left is gone before it sets off over it. */
	:global([data-nerve] :is(.post-content, [data-intro])) {
		transition: opacity 240ms ease-out;
	}
	:global([data-nerve='out'] .post-content),
	:global([data-nerve='back'] [data-intro]) {
		opacity: 0;
	}
	:global([data-nerve='back']::view-transition-old(root)) {
		animation-duration: 140ms;
	}
	/* While the branch is on its way the trunk is not here yet. Its lower end lies down first, so
	   the sections bud off it from the last one up, each twig out of the fibre with its title. */
	:global([data-nerve]) .trunk {
		visibility: hidden;
	}
	.bud,
	li {
		transition:
			transform 420ms var(--ease-out) calc(var(--up) * 45ms),
			opacity 420ms ease-out calc(var(--up) * 45ms);
	}
	:global([data-nerve]:not([data-nerve='near'])) .bud {
		transform: scale(0);
	}
	:global([data-nerve]:not([data-nerve='near'])) li {
		opacity: 0;
	}
	/* The section you are in: its bead swells inside a ring, as on the homepage. */
	.here {
		position: absolute;
		right: 14px;
		width: 16px;
		height: 16px;
		border: 1px solid var(--blue);
		border-radius: 48% 52% 46% 54%;
		background: radial-gradient(circle, var(--blue) 4.5px, transparent 5px);
		transform: translateY(-50%);
		transition: top 420ms var(--ease-out);
	}
	ol {
		position: relative;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	a {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		height: var(--step);
		padding-right: 40px;
		color: var(--muted);
		text-align: right;
		text-decoration: none;
		transition:
			color var(--motion-fast) ease-out,
			opacity 260ms ease-out,
			translate 260ms var(--ease-out);
	}
	a:hover,
	.active a {
		color: var(--ink);
	}
	/* Titles come out from the section you are in, one after another. */
	.blog-toc:hover a,
	.blog-toc:focus-within a {
		transition-delay: 0ms, calc(var(--far) * 28ms), calc(var(--far) * 28ms);
	}
	@media (hover: hover) {
		.reading:not(:hover, :focus-within) li:not(.active) a {
			opacity: 0;
			translate: 8px 0;
		}
	}
	a:focus-visible {
		outline: 2px solid var(--blue);
		outline-offset: -2px;
		border-radius: 2px;
	}
	@media (prefers-reduced-motion: reduce) {
		a,
		li,
		.bud,
		.here {
			transition: none;
		}
	}
</style>

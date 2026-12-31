<script lang="ts">
	// The contents of a post (its main headings, or paragraphs that are only a bold heading, or
	// the places its text marks [[section: name]]; they get ids if they lack them), drawn in the left margin as a nerve: a bead for each section, and ink
	// that runs down the fibre as you read. At the top of the post every title shows; once you
	// are reading, only the section you are in, until you point at the nerve or tab into it.
	// A post without sections has the nerve and one bead, its end; narrow screens have the nerve
	// alone, beads on the line. Coming from the homepage, the trunk is the essay's own branch of
	// the cell (nerve.ts): while that is on its way the nerve waits, then buds its sections.
	import { onMount } from 'svelte';
	import { noMargin } from '$lib/lab/nerve';

	const TWIG = 24; // px from the svg's left edge to the trunk
	const HEAD = 18; // px of bare trunk above the first section
	let sections: { id: string; text: string }[] = $state([]);
	let active = $state(-1);
	let read = $state(0); // px of the fibre inked so far
	let left = $state(0);
	let width = $state(0);
	let step = $state(37); // px between sections
	let jumped: number | undefined; // the section last chosen here, until you scroll on yourself
	let present = $state(false);
	let narrow = $state(false);
	let covered = $state(false); // a wide plate is passing through the margin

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
		const phone = matchMedia(noMargin);
		const wide = matchMedia('(min-width: 1180px)');
		const prose = document.querySelector<HTMLElement>('.post-content');
		const all = (what: string) => [
			...(prose?.querySelectorAll<HTMLElement>(`.blog-prose ${what}`) ?? [])
		];
		const bold = all('p').filter(
			(p) =>
				p.firstElementChild?.matches('strong') && p.textContent === p.firstElementChild.textContent
		);
		// Posts differ in which level they use for their sections.
		const plates = all('.wide');
		const heads =
			[all('[data-section]'), all('h2'), all('h3'), all('h4'), bold].find((l) => l.length > 1) ??
			[];
		const name = (h: HTMLElement) =>
			h.dataset.section ?? h.textContent!.trim().replace(/[.:]$/, '');
		for (const h of heads) {
			if (h.id) continue;
			const base = (
				name(h)
					.toLowerCase()
					.match(/[a-z0-9]+/g) ?? ['section']
			).join('-');
			let id = base;
			for (let n = 2; document.getElementById(id); n++) id = `${base}-${n}`;
			h.id = id;
		}
		sections = heads.map((h) => ({ id: h.id, text: name(h) }));

		// The trunk hangs under the end of "Back" where that leaves the titles room, never closer
		// than 48px to the text.
		const place = () => {
			present = !!prose && !phone.matches;
			if (!present || !prose) return;
			narrow = !wide.matches;
			const edge =
				prose.getBoundingClientRect().left + parseFloat(getComputedStyle(prose).paddingLeft);
			const back = document.querySelector('.post-nav .text-link')?.getBoundingClientRect().right;
			const right = back && back - 200 >= 24 && back <= edge - 48 ? back : edge - 48;
			// On narrow screens it runs down the middle of what margin there is.
			left = narrow ? 0 : Math.max(24, right - 320);
			width = narrow ? edge / 2 + 4 : right - left;
			// Titles are at most about 7.5px a letter: where one takes two lines they all stand further apart.
			const wraps = !narrow && sections.some((s) => s.text.length * 7.5 > width - 40);
			step = Math.min(
				sections.length ? (wraps ? 50 : 37) : 400,
				(innerHeight - 180) / Math.max(1, sections.length)
			);
		};
		// A section begins when its heading passes a line near the top of the window, high enough
		// that jumping to a short section does not count as the next; the ink reaches its bead
		// then, and runs on towards the next as you read. Where the page runs out the line goes
		// down to meet the last sections, as they cannot come up to it.
		let raf = 0;
		const track = () => {
			if (!present || raf) return;
			raf = requestAnimationFrame(() => {
				raf = 0;
				if (!prose) return;
				covered = plates.some((plate) => {
					const box = plate.getBoundingClientRect();
					return box.left < left + width + 16 && box.top < 108 + length && box.bottom > 76;
				});
				const rest = document.documentElement.scrollHeight - innerHeight - scrollY;
				const line = Math.max(Math.min(innerHeight / 3, 180), innerHeight - rest);
				const tops = [prose, ...heads].map((h) => h.getBoundingClientRect().top);
				tops.push(prose.getBoundingClientRect().bottom - innerHeight + line);
				const at = tops.filter((t) => t <= line).length - 1; // 0: before the first section
				active = jumped ?? Math.min(at, heads.length) - 1;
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
		for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown'])
			addEventListener(type, () => (jumped = undefined), { passive: true, signal });
		const resize = () => {
			place();
			track();
		};
		const setMargin = () => {
			if (phone.matches) {
				present = false;
				removeEventListener('scroll', track);
				removeEventListener('resize', resize);
			} else {
				addEventListener('scroll', track, { passive: true, signal });
				addEventListener('resize', resize, { signal });
				resize();
			}
		};
		phone.addEventListener('change', setMargin, { signal });
		setMargin();
		return () => {
			off.abort();
			cancelAnimationFrame(raf);
		};
	});

	const go = (e: MouseEvent, i: number) => {
		e.preventDefault();
		const { id } = sections[i];
		active = jumped = i;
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
		class:covered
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
							onclick={(e) => go(e, i)}>{s.text}</a
						>
					</li>
				{/each}
			</ol>
		{/if}
	</nav>
{/if}

<style>
	/* Section headings stop short of the window's top edge when jumped to. */
	:global(.blog-prose :is(h2, h3, h4, p[id], [data-section])) {
		scroll-margin-top: 32px;
	}
	.blog-toc {
		position: fixed;
		top: 92px;
		font: 400 15px / 1.3 var(--font-body);
		letter-spacing: -0.01em;
		transition: opacity 260ms ease-out;
	}
	.covered {
		opacity: 0;
		pointer-events: none;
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

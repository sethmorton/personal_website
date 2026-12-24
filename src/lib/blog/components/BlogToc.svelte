<script lang="ts">
	// The contents of a post with two or more sections (its h2s, which get ids if they lack them),
	// drawn in the left margin as a nerve: a bead for each section, and ink that runs down the
	// fibre as you read. At the top of the post every title shows; once you are reading, only
	// the section you are in, until you point at the nerve or tab into it. Wide screens only.
	import { onMount } from 'svelte';

	const TWIG = 24; // px from the trunk to a bead
	const HEAD = 18; // px of bare trunk above the first section
	let sections: { id: string; text: string }[] = $state([]);
	let active = $state(-1);
	let read = $state(0); // px of the fibre inked so far
	let left = $state(0);
	let width = $state(0);
	let step = $state(37); // px between sections
	let present = $state(false);

	const y = (i: number) => HEAD + (i + 0.5) * step;
	const length = $derived(HEAD + sections.length * step);
	/** The trunk wavers down the margin and ends in the last bead; the others branch off it. */
	const nerve = $derived.by(() => {
		const last = sections.length - 1;
		let trunk = `M${TWIG} 0`;
		for (let i = 0, from = 0; i < last; from = y(i++) - 9) {
			const to = y(i) - 9,
				lean = i % 2 ? 2.4 : -2.4;
			trunk += `C${TWIG + lean} ${from + (to - from) / 3} ${TWIG - lean} ${to - (to - from) / 3} ${TWIG} ${to}`;
		}
		const twig = (i: number) => `C${TWIG} ${y(i) - 2} ${TWIG - 5} ${y(i)} 6 ${y(i)}`;
		const twigs = sections.slice(0, last).map((_, i) => `M${TWIG} ${y(i) - 9}${twig(i)}`);
		return [trunk + twig(last), ...twigs].join('');
	});

	onMount(() => {
		const wide = matchMedia('(min-width: 1180px)');
		const prose = document.querySelector<HTMLElement>('.post-content');
		const heads = [...(prose?.querySelectorAll<HTMLElement>('.blog-prose h2') ?? [])];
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
			present = sections.length >= 2 && wide.matches && !!prose;
			if (!present || !prose) return;
			const edge =
				prose.getBoundingClientRect().left + parseFloat(getComputedStyle(prose).paddingLeft);
			const back = document.querySelector('.post-nav .text-link')?.getBoundingClientRect().right;
			const right = back && back - 200 >= 24 && back <= edge - 48 ? back : edge - 48;
			left = Math.max(24, right - 260);
			width = right - left;
			step = Math.min(37, (innerHeight - 180) / sections.length);
		};
		// A section begins when its heading passes the upper third of the window; the ink reaches
		// its bead just then, and runs on towards the next as you read.
		let raf = 0;
		const track = () => {
			if (raf) return;
			raf = requestAnimationFrame(() => {
				raf = 0;
				if (!prose || !heads.length) return;
				const line = innerHeight / 3;
				const tops = [prose, ...heads].map((h) => h.getBoundingClientRect().top);
				tops.push(prose.getBoundingClientRect().bottom - innerHeight + line);
				const at = tops.filter((t) => t <= line).length - 1; // 0: before the first section
				active = Math.min(at, heads.length) - 1;
				if (at < 0) return void (read = 0);
				const stops = [0, ...heads.map((_, i) => y(i) + 6)];
				const from = stops[Math.min(at, heads.length)],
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
		aria-label="Contents"
		style:left="{left}px"
		style:width="{width}px"
		style:--step="{step}px"
	>
		{#snippet fibre()}
			<path d={nerve} />
			{#each sections as s, i (s.id)}
				<circle cx="6" cy={y(i)} r="3" />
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
		{#if active >= 0}
			<span class="here" style:top="{y(active)}px"></span>
		{/if}
		<ol style:padding-top="{HEAD}px">
			{#each sections as s, i (s.id)}
				<li class:active={i === active} style:--far={Math.abs(i - Math.max(0, active))}>
					<a
						href="#{s.id}"
						aria-current={i === active ? 'location' : undefined}
						onclick={(e) => go(e, s.id)}>{s.text}</a
					>
				</li>
			{/each}
		</ol>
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
		.here {
			transition: none;
		}
	}
</style>

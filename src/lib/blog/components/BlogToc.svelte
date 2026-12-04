<script lang="ts">
	// A quiet table of contents in the left margin of a post with two or more sections (its
	// h2s, which get ids if they lack them). The section you are reading is marked; the list
	// folds away to a single "Contents" button, and stays folded. Wide screens only.
	import { onMount } from 'svelte';

	const STORE = 'toc-folded';
	let sections: { id: string; text: string }[] = $state([]);
	let active = $state('');
	let open = $state(true);
	let left = $state(0);
	let width = $state(0);
	let present = $state(false);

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
		open = localStorage.getItem(STORE) !== '1';

		// Placed in the margin under "Back", its fold button level with Back's right edge (where
		// that leaves it room), never closer than 48px to the text. The active section is the
		// last heading above the upper third of the window.
		const place = () => {
			present = sections.length >= 2 && wide.matches && !!prose;
			if (!present || !prose) return;
			const edge =
				prose.getBoundingClientRect().left + parseFloat(getComputedStyle(prose).paddingLeft);
			const back = document.querySelector('.post-nav .text-link')?.getBoundingClientRect().right;
			const right = back && back - 180 >= 24 && back <= edge - 48 ? back : edge - 48;
			left = Math.max(24, right - 220);
			width = right - left;
		};
		let raf = 0;
		const track = () => {
			if (raf) return;
			raf = requestAnimationFrame(() => {
				raf = 0;
				const line = innerHeight / 3;
				active = heads.filter((h) => h.getBoundingClientRect().top <= line).at(-1)?.id ?? '';
			});
		};
		const off = new AbortController(),
			signal = off.signal;
		addEventListener('scroll', track, { passive: true, signal });
		addEventListener('resize', place, { signal });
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
	const fold = (folded: boolean) => {
		open = !folded;
		localStorage.setItem(STORE, folded ? '1' : '0');
	};
</script>

{#if present}
	<nav class="blog-toc" aria-label="Contents" style:left="{left}px" style:width="{width}px">
		{#if open}
			<div class="head">
				<p class="title">Contents</p>
				<button class="close" aria-label="Hide contents" onclick={() => fold(true)}>×</button>
			</div>
			<ol>
				{#each sections as s (s.id)}
					<li class:active={s.id === active}>
						<a
							href="#{s.id}"
							aria-current={s.id === active ? 'location' : undefined}
							onclick={(e) => go(e, s.id)}>{s.text}</a
						>
					</li>
				{/each}
			</ol>
		{:else}
			<button class="title reopen" aria-expanded="false" onclick={() => fold(false)}
				>Contents</button
			>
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
		top: 112px;
		max-height: calc(100vh - 160px);
		overflow-y: auto;
		font: 400 15px / 1.45 var(--font-body);
		color: var(--muted);
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		margin-bottom: 14px;
	}
	.title {
		margin: 0;
		font: inherit;
		color: var(--ink);
	}
	button {
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
	}
	.close {
		font: 300 18px / 1 var(--font-body);
		color: var(--muted);
	}
	.close:hover,
	.reopen:hover {
		color: var(--blue);
	}
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		position: relative;
		margin: 0 0 9px;
		padding-left: 14px;
	}
	/* The current section: in ink, with a short tick beside it. */
	li.active::before {
		content: '';
		position: absolute;
		left: 0;
		top: 0.7em;
		width: 7px;
		height: 1px;
		background: var(--ink);
	}
	a {
		color: inherit;
		text-decoration: none;
		transition: color var(--motion-fast) ease-out;
	}
	a:hover,
	li.active a {
		color: var(--ink);
	}
	li.active a {
		font-weight: 500;
	}
	a:focus-visible,
	button:focus-visible {
		outline: 2px solid var(--blue);
		outline-offset: 3px;
		border-radius: 2px;
	}
</style>

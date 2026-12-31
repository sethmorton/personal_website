<script lang="ts">
	import { onMount } from 'svelte';
	import { browser } from '$app/environment';
	import SEO from '$lib/blog/components/SEO.svelte';
	import Bio from '$lib/lab/Bio.svelte';
	import Blossom from '$lib/lab/Blossom.svelte';
	import Grass from '$lib/lab/Grass.svelte';
	import Seed from '$lib/lab/Seed.svelte';
	import Sky from '$lib/lab/Sky.svelte';
	import { selectedWriting, socialLinks } from '$lib/data/writing';
	import { mountInk } from '$lib/lab/inkNeurons';
	import traceUrl from '$lib/lab/trace.json?url';

	let { data } = $props();
	let named = $state<string>();
	const RELATED = [[], [2, 3], [1, 3], [1, 2], []];
	// Only the server-rendered homepage enters with the cell still growing.
	const arriving = !browser || !!document.querySelector('main.arriving');
	let home: HTMLElement;
	let figure: HTMLElement;
	let branches: HTMLElement;
	let ink: ReturnType<typeof mountInk> | undefined;

	const essayHover = (e: PointerEvent | FocusEvent, on: boolean) => {
		const li = (e.target as Element).closest<HTMLElement>('[data-essay]');
		if (!li || li.contains(e.relatedTarget as Node | null)) return;
		ink?.hover(Number(li.dataset.essay), on);
	};
	const enter = (e: PointerEvent | FocusEvent) => essayHover(e, true);
	const leave = (e: PointerEvent | FocusEvent) => essayHover(e, false);
	onMount(() => {
		ink = mountInk({ home, figure, branches, related: RELATED });
		return () => ink?.destroy();
	});
</script>

<SEO
	title="Seth Morton"
	description="Seth Morton — founder and engineer exploring AI, biology, continual learning, and thermodynamic computation. Essays, projects, and research."
	type="website"
	twitterCard="summary_large_image"
/>

<svelte:head>
	<link rel="preload" href={traceUrl} as="fetch" crossorigin="anonymous" fetchpriority="low" />
</svelte:head>

<main class="home" class:arriving bind:this={home}>
	<div bind:this={figure} class="ink"></div>
	<Sky />
	<div class="content">
		<Seed />
		<section class="intro" data-intro aria-labelledby="name">
			<header>
				<span class="portrait">
					<img src="/seth_image.jpg" alt="" width="56" height="56" />
					<!-- One pen loop that overshoots its start, drawn on hover. -->
					<svg viewBox="0 0 100 100" aria-hidden="true"
						><path
							pathLength="1"
							d="M78 14C62 2 24 4 9 30-4 54 10 88 44 95 74 101 97 80 96 50 95 26 80 10 56 7"
						/></svg
					>
				</span>
				<h1 id="name" data-text>Seth Morton</h1>
			</header>
			<div class="bio" data-text><Bio /></div>
 			<nav aria-label="Personal writing" data-text>
 				<a href="/philosophy"><span class="pen-link">Philosophy &amp; mission</span></a>
 				<a href="/insights"><span class="pen-link">Insights</span></a>
 			</nav>
			<footer data-text aria-label="Social links">
				{#each socialLinks as link}
					<a
						href={link.href}
						target="_blank"
						rel="noopener noreferrer"
						aria-label={link.label}
						title={link.label}
						class="social-icon"
					>
						{#if link.label === 'Twitter'}
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path
									fill="currentColor"
									d="M17.53 3H20.8l-7.14 8.16L22 21h-6.56l-5.14-6.72L4.42 21H1.14l7.64-8.73L.8 3h6.72l4.64 6.13L17.53 3Zm-1.15 16.17h1.81L6.55 4.74H4.61l11.77 14.43Z"
								/>
							</svg>
						{:else if link.label === 'LinkedIn'}
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path
									fill="none"
									stroke="currentColor"
									stroke-width="1.65"
									stroke-linecap="round"
									stroke-linejoin="round"
									d="M4.5 3.75h15a.75.75 0 0 1 .75.75v15a.75.75 0 0 1-.75.75h-15a.75.75 0 0 1-.75-.75v-15a.75.75 0 0 1 .75-.75ZM8 10.5v6M8 7.5v.01M12 16.5v-6m0 2.1c.55-1.3 1.75-2.1 3.05-2.1 1.7 0 2.7 1.15 2.7 3.1v2.9"
								/>
							</svg>
						{:else}
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path
									fill="none"
									stroke="currentColor"
									stroke-width="1.65"
									stroke-linecap="round"
									stroke-linejoin="round"
									d="M3.75 6.5h16.5a.75.75 0 0 1 .75.75v9.5a.75.75 0 0 1-.75.75H3.75a.75.75 0 0 1-.75-.75v-9.5a.75.75 0 0 1 .75-.75Zm.5.6 7.75 5.65 7.75-5.65"
								/>
							</svg>
						{/if}
					</a>
				{/each}
			</footer>
		</section>

		<section class="writing" aria-labelledby="writing-label">
			<div bind:this={branches} class="branches"></div>
			<div class="writing-heading" data-text>
				<h2 id="writing-label">Selected writing</h2>
				<a href="/blog"
					><span class="pen-link"
						>All writing <span class="outbound" aria-hidden="true">↗</span></span
					></a
				>
			</div>
			<ul onpointerover={enter} onpointerout={leave} onfocusin={enter} onfocusout={leave}>
				{#each selectedWriting as post, i}
					<li data-essay={i}>
						<Blossom />
						<a href={post.href} data-text onclick={() => ink?.visit(i)}>
							<span class="essay-title" data-title
								><span class="title-words">{post.title}</span></span
							>
							<span class="essay-description">{post.description}</span>
						</a>
					</li>
				{/each}
			</ul>
			<nav class="more" aria-labelledby="more-label" data-text>
				<p id="more-label" class="more-label">More essays</p>
				<p class="more-name" aria-hidden="true">{named ?? 'More essays'}</p>
				<div class="plates">
					{#each data.moreWriting as post}
						<a
							href={post.href}
							onpointerenter={() => (named = post.title)}
							onpointerleave={() => (named = undefined)}
							onfocus={() => (named = post.title)}
							onblur={() => (named = undefined)}
						>
							<img src="/blog/{post.slug}.thumb.webp" alt="" />
							<span class="plate-title">{post.title}</span>
						</a>
					{/each}
				</div>
			</nav>
		</section>
	</div>
	<Grass {arriving} />
</main>

<style>
	.home {
		position: relative;
		height: 100svh;
		min-height: 720px;
		overflow: hidden;
		touch-action: manipulation; /* quick taps in the grass count, not zoom */
		color: var(--ink);
	}
	.ink {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
	.content {
		position: relative;
		height: 100%;
 		max-width: max(928px, 160svh);
		margin: 0 auto;
		container-type: inline-size;
	}
	.intro {
		position: absolute;
		left: 5%;
		top: 9%;
		width: 32%;
	}
	header {
		display: flex;
		align-items: flex-end;
		width: fit-content;
		gap: clamp(14px, 1.3cqw, 48px);
		margin-bottom: clamp(24px, 2.5cqw, 80px);
	}
	.portrait {
		position: relative;
		flex-shrink: 0;
		width: clamp(48px, 4.2cqw, 160px);
		height: clamp(48px, 4.2cqw, 160px);
		margin-bottom: 0.3cqw;
	}
	.portrait img {
		display: block;
		width: 100%;
		height: 100%;
		border-radius: 50%;
		object-fit: cover;
		transition:
			rotate 480ms cubic-bezier(0.34, 1.56, 0.64, 1),
			scale 480ms cubic-bezier(0.34, 1.56, 0.64, 1);
	}
	.portrait svg {
		position: absolute;
		inset: -16%;
		overflow: visible;
		fill: none;
		stroke: var(--blue);
		stroke-width: 2;
		stroke-linecap: round;
		stroke-dasharray: 1;
		stroke-dashoffset: 1;
		transition: stroke-dashoffset 260ms ease-in;
	}
	.branches {
		display: none;
	}
	/* Name or portrait: the photo tips and springs, and a pen circles it. */
	@media (hover: hover) {
		header:hover .portrait img {
			rotate: -7deg;
			scale: 1.07;
		}
		header:hover .portrait svg {
			stroke-dashoffset: 0;
			transition: stroke-dashoffset 560ms cubic-bezier(0.6, 0, 0.2, 1) 60ms;
		}
	}
	h1 {
		font: 400 clamp(48px, 4.7cqw, 172px) / 0.91 var(--font-display);
		letter-spacing: -0.045em;
		white-space: nowrap;
	}
	.bio {
		font: 400 clamp(15px, 1.13cqw, 44px) / 1.6 var(--font-body);
	}
	.bio :global(p + p) {
		margin-top: 1em;
	}
	.bio :global(p:first-child)::first-line {
		font-weight: 450;
	}
	.home :global(a) {
		color: var(--blue);
		cursor: pointer;
		-webkit-tap-highlight-color: rgb(40 97 122 / 12%);
		text-decoration: none;
	}
	.bio :global(a),
	.pen-link {
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.22em;
		text-decoration-color: color-mix(in srgb, var(--blue) 42%, transparent);
		font-variation-settings:
			'wght' 400,
			'opsz' 16;
		transition: text-decoration-color 180ms ease-out;
	}
 	.bio :global(a:is(:hover, :focus-visible, :active)),
 	a:is(:hover, :focus-visible, :active) .pen-link {
		text-decoration-color: var(--blue);
	}
 	nav,
 	footer {
 		display: flex;
 		flex-wrap: wrap;
 		align-items: center;
 		column-gap: 1.5em;
 		width: fit-content;
 	}
	nav {
		margin-top: 0.85em;
		font: 400 clamp(16px, 1.3cqw, 48px) / 1.5 var(--font-body);
		letter-spacing: -0.025em;
	}
	nav .pen-link {
		text-decoration-color: transparent;
		font-variation-settings:
			'wght' 500,
			'opsz' 24;
	}
	footer {
		margin-top: 0.35em;
		column-gap: 1.05em;
	}
	nav a,
	footer a {
		display: inline-flex;
		align-items: center;
		min-height: 36px;
	}
	.social-icon {
		color: var(--muted);
		text-decoration: none;
		padding: 6px 2px;
		transition:
			color 180ms ease-out,
			transform 180ms ease-out;
	}
	.social-icon svg {
		width: clamp(16px, 1.25cqw, 34px);
		height: clamp(16px, 1.25cqw, 34px);
		display: block;
	}
	.social-icon:is(:hover, :focus-visible, :active) {
		color: var(--blue);
		transform: translateY(-1px);
	}
	.writing {
		position: absolute;
		left: 61%;
		top: 9%;
		bottom: 13%;
		width: 32%;
		display: flex;
		flex-direction: column;
	}
	.writing-heading {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 20px;
		margin-bottom: clamp(22px, 2.4cqw, 80px);
	}
	h2 {
		color: color-mix(in srgb, var(--ink) 65%, var(--paper));
		font: italic 400 clamp(15px, 1.08cqw, 40px) / 1.4 var(--font-body);
	}
	.writing-heading a {
		display: inline-flex;
		align-items: center;
		flex-shrink: 0;
		font: 400 clamp(13px, 0.9cqw, 34px) / 1.4 var(--font-body);
	}
	.outbound {
		display: inline-block;
		margin-left: 0.2em;
	}
	ul {
		flex: 1;
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
	}
	li {
		--title: clamp(18px, 1.55cqw, 58px);
		position: relative;
	}
	li a {
		display: block;
		padding: 6px 0 6px 32px;
		margin: -6px 0 -6px -32px;
	}
	.essay-title {
		position: relative;
		display: block;
		font: 400 var(--title) / 1.25 var(--font-body);
		font-variation-settings:
			'wght' 400,
			'opsz' 36;
		letter-spacing: -0.035em;
		color: color-mix(in srgb, var(--ink) calc(var(--lit, 0) * 100%), var(--blue));
	}
	.essay-title::before {
		content: '';
		position: absolute;
		box-sizing: border-box;
		left: -27px;
		top: calc(0.625em - 7px);
		width: 14px;
		height: 14px;
		border: 1px solid var(--blue);
		border-radius: 48% 52% 46% 54%;
		opacity: calc(0.2 + var(--lit, 0) * 0.8);
		transform: scale(calc(0.8 + var(--lit, 0) * 0.2));
	}
	.title-words {
		padding-bottom: 4px;
		background: var(--pen) no-repeat left bottom / calc(var(--lit, 0) * 100%) 7px;
		-webkit-box-decoration-break: clone;
		box-decoration-break: clone;
		transition: background-size 180ms ease-out;
	}
	li a:is(:hover, :focus-visible, :active) .title-words {
		background-size: 100% 7px;
	}
	li a:is(:focus-visible, :active) .essay-title {
		color: var(--ink);
	}
	.essay-description {
		display: block;
		margin-top: 0.6em;
		font: 400 clamp(12px, 0.85cqw, 31px) / 1.5 var(--font-ui);
		color: color-mix(in srgb, var(--ink) 70%, var(--paper));
	}
	.more {
		display: block;
		margin-top: clamp(20px, 2.2cqw, 72px);
		font: 400 clamp(13px, 0.95cqw, 36px) / 1.4 var(--font-body);
		letter-spacing: 0;
	}
	.more-name {
		color: color-mix(in srgb, var(--ink) 70%, var(--paper));
		font-style: italic;
		white-space: nowrap;
	}
	/* The name line stands in for both on a pointer screen; phones print every title. */
	.more-label,
	.plate-title {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	.plates {
		display: flex;
		justify-content: space-between;
		margin-top: 0.6em;
	}
	.plates a {
		position: relative;
		width: 11%;
	}
	.plates img {
		display: block;
		width: 100%;
		aspect-ratio: 1;
		object-fit: contain;
		opacity: 0.75;
		mix-blend-mode: multiply;
		transition:
			opacity 180ms ease-out,
			translate 180ms ease-out;
	}
	:global(:root[data-night]) .plates img {
		filter: var(--art);
		mix-blend-mode: var(--art-blend);
	}
	.plates a:is(:hover, :focus-visible) img {
		opacity: 1;
		translate: 0 -3px;
	}
	.home :global(a:focus-visible) {
		outline: 2px solid var(--blue);
		outline-offset: 5px;
		border-radius: 2px;
	}
	@media (min-width: 761px) and (max-height: 780px) {
		.intro {
			top: 8%;
		}
		.writing {
			top: 8%;
			bottom: 8%;
		}
		.writing-heading {
			margin-bottom: 20px;
		}
	}
	@media (min-width: 761px) and (max-width: 980px) {
		.home {
			min-height: 800px;
		}
	}
	@media (min-width: 761px) and (max-width: 1240px),
		(min-width: 761px) and (max-height: 780px) {
		.bio {
			font-size: 14px;
			line-height: 1.45;
		}
		.bio :global(p + p) {
			margin-top: 0.7em;
		}
	}
 	@media (min-width: 761px) and (max-width: 980px),
 		(min-width: 761px) and (max-height: 690px) {
 		.intro,
 		.writing {
 			top: 5%;
 			width: 36%;
 		}
 		.writing {
 			left: 59%;
 			bottom: 5%;
 		}
 		header {
 			margin-bottom: 16px;
 		}
 		h1 {
 			font-size: clamp(36px, 4.7cqw, 48px);
 		}
 		li {
 			--title: 17px;
 		}
 		.essay-description {
 			margin-top: 0.35em;
 			line-height: 1.35;
 		}
 	}
	@media (pointer: coarse) and (min-width: 761px) {
		.writing-heading a {
			margin-block: -12px;
		}
	}
	@media (max-width: 760px), (pointer: coarse) {
		nav a, footer a, .writing-heading a {
			min-height: 44px;
		}
		.social-icon {
			justify-content: center;
			min-width: 44px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.home :global(a),
		.pen-link,
		.title-words,
		.plates img,
		.portrait img,
		.portrait svg {
			transition: none;
		}
	}
	@media (max-width: 760px) {
		.home {
			display: grid;
			grid-template-areas: 'intro' 'list';
			grid-template-columns: minmax(0, 600px);
			justify-content: center;
			align-content: start;
			height: auto;
			min-height: 100svh;
			padding-bottom: 14rem; /* the grass, and its words */
		}
		.content {
			display: contents;
		}
		.ink {
			grid-area: intro;
			position: relative;
			align-self: start;
			height: auto;
			aspect-ratio: 390 / 282;
		}
		.intro,
		.writing {
			position: relative;
			inset: auto;
			width: 100%;
			padding-inline: var(--gutter);
		}
		.intro {
			grid-area: intro;
			display: flex;
			flex-direction: column;
		}
		header {
			order: -2;
			position: relative;
			align-items: flex-start;
			margin: 0;
			min-height: min(72vw, 432px);
			padding-top: min(7.5vw, 45px);
			font-size: min(13.7vw, 82px);
		}
		h1 {
			width: min-content;
			white-space: normal;
			font: 450 1em / 0.99 var(--font-body);
			letter-spacing: -0.055em;
		}
		.portrait {
			position: absolute;
			right: 0.16em;
			top: 0.68em;
			width: 0.82em;
			height: 0.82em;
			margin: 0;
		}
		nav {
			order: -1;
			margin: 0 0 1.1rem;
			max-width: calc(100% - 44px);
			font-size: clamp(1rem, 4.7vw, 1.25rem);
			column-gap: clamp(0.75rem, 4vw, 1.4em);
		}
		.bio {
			font-size: var(--text-body);
			line-height: 1.62;
			text-wrap: pretty;
		}
		footer {
			margin: 0.75rem 0 0 -12px;
			column-gap: 0.25rem;
		}
		.social-icon svg {
			width: 20px;
			height: 20px;
		}
		.writing {
			grid-area: list;
			margin-top: 2.5rem;
			--branch-width: clamp(80px, 24vw, 136px);
		}
		.branches {
			display: block;
			position: absolute;
			inset: 0 auto 0 0;
			width: var(--branch-width);
			height: 100%;
			pointer-events: none;
			mix-blend-mode: var(--ink-blend);
			mask-image: linear-gradient(transparent 40px, black 4.5rem, black 88%, transparent);
		}
		.writing-heading {
			align-items: center;
			margin-bottom: 1.4rem;
			gap: 0.5rem;
		}
		h2 {
			font-size: clamp(1.1rem, 5.4vw, 1.55rem);
			letter-spacing: -0.03em;
			color: var(--ink);
		}
		.writing-heading a {
			font-size: 0.875rem;
		}
		ul {
			gap: 1.85rem;
			padding-left: calc(var(--branch-width) - var(--gutter));
		}
		li {
			--title: clamp(1.25rem, 5.6vw, 1.5rem);
		}
		.essay-title {
			text-wrap: balance;
		}
		.essay-description {
			margin-top: 0.45em;
			font-size: 0.9375rem;
			line-height: 1.4;
			text-wrap: pretty;
		}
		.more {
			order: 0;
			max-width: none;
			margin: 3rem 0 0;
			font-size: 1rem;
		}
		.more-name {
			display: none;
		}
		.more-label {
			position: static;
			width: auto;
			height: auto;
			clip-path: none;
			font-size: clamp(1.1rem, 5.4vw, 1.55rem);
			font-style: italic;
			letter-spacing: -0.03em;
		}
		.plates {
			display: grid;
			grid-template-columns: 1fr 1fr;
			gap: 1.5rem 1.25rem;
			margin-top: 1.25rem;
		}
		.plates a {
			width: auto;
		}
		.plates img {
			width: 64px;
			object-position: left center;
			opacity: 1;
		}
		.plate-title {
			position: static;
			display: block;
			width: auto;
			height: auto;
			clip-path: none;
			margin-top: 0.5rem;
			line-height: 1.3;
			text-wrap: balance;
		}
	}
</style>

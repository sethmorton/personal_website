<script lang="ts">
	import { onMount } from 'svelte';
	import type { Article } from '$lib/blog/render';
	import 'katex/dist/katex.min.css';
	import VariantFigure from '$lib/blog/anim/VariantFigure.svelte';
	import BlogToc from '$lib/blog/components/BlogToc.svelte';
	import HeroHiss from '$lib/blog/components/HeroHiss.svelte';
	import '$lib/styles/prose.css';

	const heroes = import.meta.glob<string>('../heroes/*.webp', {
		eager: true,
		query: '?url',
		import: 'default'
	});
	let {
		publishDate,
		content,
		backHref,
		restoreScroll = false,
		title = '',
		image = '',
		teaser = '',
		hiss = false
	}: {
		publishDate: string;
		content: Article;
		backHref: string;
		restoreScroll?: boolean;
		title?: string;
		image?: string;
		teaser?: string;
		hiss?: boolean;
	} = $props();

	const heroTitle = $derived(content.title ?? title);
	const mobileImage = $derived(heroes[image.replace('/blog/', '../heroes/')]);
	const MONTHS = [
		'January',
		'February',
		'March',
		'April',
		'May',
		'June',
		'July',
		'August',
		'September',
		'October',
		'November',
		'December'
	];
	const formatDate = (value: string) => {
		const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
		if (!m) return value ?? '';
		return `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`;
	};
	const formattedDate = $derived(formatDate(publishDate));
	let filmOpen = $state(false);

	let article: HTMLElement;

	// Each `[[pendulum]]` hangs at the last era's angle until all of it can be seen, then swings.
	onMount(() => {
		const observer = new IntersectionObserver(
			(entries) => {
				for (const { isIntersecting, target } of entries) {
					if (!isIntersecting) continue;
					target.classList.replace('waiting', 'swinging');
					observer.unobserve(target);
				}
			},
			{ threshold: 1, rootMargin: '0px 0px -12% 0px' }
		);
		for (const pendulum of article.querySelectorAll('.pendulum')) {
			pendulum.classList.add('waiting');
			observer.observe(pendulum);
		}
		return () => observer.disconnect();
	});

	/** Pictures below the fold load lazily: fetch them all, so none prints blank. */
	async function print() {
		await Promise.all(
			[...article.querySelectorAll('img')].map((img) => {
				img.loading = 'eager';
				return img.decode().catch(() => {}); // a missing picture should not stop the page
			})
		);
		window.print();
	}
</script>

<div class="post-shell">
	<BlogToc />
	<div class="post-nav page-nav">
		<a
			class="text-link"
			href={backHref}
			onclick={(event) => {
				if (!restoreScroll || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
					return;
				event.preventDefault();
				history.back();
			}}>Back</a
		>
		<button class="text-link" onclick={print}>Save as PDF</button>
	</div>
	<article class="post-content" bind:this={article}>
		<header class="blog-hero">
			{#if image}
				<div class="hero-figure">
					{#if hiss}<HeroHiss />{/if}
					<picture>
						{#if mobileImage}
							<source media="(max-width: 760px)" srcset={mobileImage} />
						{/if}
						<img src={image} alt="Illustration for {heroTitle}" fetchpriority="high" />
					</picture>
				</div>
			{/if}
			<span class="hero-rule" aria-hidden="true"></span>
			<h1 class="hero-title">{heroTitle}</h1>
			<p class="hero-meta">
				<time datetime={/^\d{4}-\d{2}-\d{2}$/.test(publishDate ?? '') ? publishDate : undefined}
					>{formattedDate}</time
				>
			</p>
			<span class="hero-rule" aria-hidden="true"></span>
			{#if teaser}
				<details class="film" bind:open={filmOpen}>
					<summary>Watch the film <span>18 seconds</span></summary>
					{#if filmOpen}
						<video
							src={teaser}
							muted
							controls
							playsinline
							preload="metadata"
							aria-label="The Shape of Inference: the horn antenna transforms into a new instrument"
						></video>
					{/if}
				</details>
			{/if}
		</header>

		<div class="blog-prose">
			{#each content.segments as seg}
				{#if 'anim' in seg}
					<VariantFigure group={seg.anim} />
				{:else}
					{@html seg.html}
				{/if}
			{/each}
		</div>
	</article>
</div>

<style>
	.post-nav {
		max-width: var(--page-width);
		margin: 0 auto;
		padding: var(--space-page) 24px 0;
		display: flex;
		justify-content: space-between;
	}
	.post-content {
		width: 100%;
		max-width: var(--reading-width);
		margin: 0 auto;
		padding: 16px 24px 96px;
	}

	.blog-hero {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		margin: 1.5rem 0 4.5rem;
	}

	.hero-figure {
		position: relative;
		margin: 0 0 3rem;
		width: 100%;
		height: 300px;
	}

	.hero-figure picture {
		display: block;
		height: 100%;
	}

	.hero-figure img {
		position: relative;
		display: block;
		width: 70%;
		height: 100%;
		margin: auto;
		object-fit: contain;
		filter: var(--art);
		animation: hero-drift 14s ease-in-out 1.2s infinite;
	}

	.film {
		width: 100%;
		margin-top: 1.5rem;
		font-family: var(--font-ui);
		font-size: var(--text-ui);
		color: var(--blue);
	}
	.film summary {
		width: fit-content;
		min-height: 44px;
		margin: 0 auto;
		padding: 10px 0;
		cursor: pointer;
	}
	.film summary span {
		margin-left: 0.5rem;
		color: var(--muted);
	}
	.film summary:focus-visible {
		outline: 2px solid var(--blue);
		outline-offset: 4px;
	}
	:global(:root[data-night]) .film video {
		filter: brightness(0.88); /* photographs and controls: only dimmed */
	}
	.film video {
		display: block;
		width: 100%;
		aspect-ratio: 16 / 9;
		margin-top: 0.75rem;
	}

	.hero-rule {
		display: block;
		width: 60px;
		height: 1px;
		background: var(--rule);
		opacity: 0.9;
	}

	.hero-title {
		margin: 2.5rem 0 0;
		font-family: var(--font-display);
		font-weight: 400;
		font-size: clamp(1.9rem, 4.4vw, 2.6rem);
		line-height: 1.14;
		letter-spacing: -0.005em;
		color: var(--ink);
		text-wrap: balance;
	}

	.hero-meta {
		margin: 1.85rem 0 2.5rem;
		font-family: var(--font-ui);
		font-size: var(--text-meta);
		color: var(--muted);
	}
	@keyframes hero-drift {
		0%,
		100% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(-5px);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.hero-figure img {
			animation: none;
		}
	}

	@media (max-width: 760px) {
		.post-nav {
			padding: 12px var(--gutter) 0;
		}
		.post-content {
			padding: 0 var(--gutter) 4rem;
		}
		.blog-hero {
			margin: 0.75rem 0 2.6rem;
		}
		.hero-figure {
			margin-bottom: 1.6rem;
			height: clamp(130px, 21svh, 200px);
		}
		.hero-rule {
			display: none;
		}
		.hero-title {
			margin: 0;
			font: 450 clamp(1.9rem, 8.35vw, 2.6rem) / 1.14 var(--font-body);
			letter-spacing: -0.035em;
		}
		.hero-meta {
			margin: 1rem 0 0;
			font-size: 0.93rem;
		}
	}

	@media print {
		.post-nav,
		.film {
			display: none;
		}
		.post-content {
			max-width: none;
			padding: 0;
		}
		.blog-hero {
			margin: 0 0 2.5rem;
		}
		.hero-figure {
			height: 200px;
			margin-bottom: 1.5rem;
		}
		.hero-figure img {
			animation: none;
		}
	}

	:global(.katex) {
		font-size: 1.1em;
	}

	:global(.katex-display) {
		overflow-x: auto;
		overflow-y: hidden;
		padding: 1em 0;
	}

	:global(.katex-error) {
		color: #cc0000;
		background-color: #ffebeb;
		padding: 0.2em 0.4em;
		border-radius: 0.2em;
	}

	:global(.markdown-body) {
		color: inherit;
	}
</style>

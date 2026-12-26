<script lang="ts">
	import SEO from '$lib/blog/components/SEO.svelte';

	const pursuit = 'https://netholabs-pursuit.vercel.app/';
	const studies = [
		{
			id: 'nethobench', title: 'Nethobench', href: `${pursuit}signal/`,
			caption: 'How do you verify a virtual mouse? An interactive study of Netholabs’ benchmark.'
		},
		{
			id: 'z1t', title: 'Z1T', href: 'https://extropic.ai/writing/z1t/',
			caption: 'What would a transformer look like if we designed it for a thermodynamic chip? With the team at Extropic.'
		},
		{
			id: 'inference', title: 'The Shape of Inference', href: '/blog/the_shape_of_inference',
			caption: 'A film and essay about how we change our minds. It starts with two astronomers and a pigeon problem.'
		}
	];

	function preview(link: HTMLAnchorElement) {
		const video = link.querySelector('video');
		if (!video || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		video.play().catch((error) => {
			if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') throw error;
		});
	}

	function playOnEntry(event: Event & { currentTarget: HTMLAnchorElement }) {
		preview(event.currentTarget);
	}
</script>

<SEO
	title="Things I’ve done – Seth Morton"
	description="Films, experiments, papers and software by Seth Morton, from virtual animals to thermodynamic computing."
	type="website"
	twitterCard="summary_large_image"
/>

<main>
	<nav aria-label="Back"><a href="/">← Seth Morton</a></nav>
	<header>
		<div>
			<h1>Things I’ve <em>done</em></h1>
			<p>
				I started my first company at 12. I finished CS at Northeastern in my first year, left to
				study philosophy at Tufts, then dropped out to build tools for biologists in San Francisco.
			</p>
			<p>
				I went in wanting to build better models of biology. I got just as obsessed with the chips
				they’d run on.
			</p>
		</div>
		<a class="feature" href={pursuit} use:preview onpointerenter={playOnEntry} onfocus={playOnEntry}>
			<video muted playsinline preload="none" aria-hidden="true"
				poster="/work/pursuit.webp" src="/work/pursuit.mp4"></video>
			<span><em>Pursuit</em> · My 20-second film about Netholabs <span aria-hidden="true">↗</span></span>
		</a>
	</header>

	<div class="plates">
		{#each studies as study}
			<a href={study.href} onpointerenter={playOnEntry} onfocus={playOnEntry}>
				{#if study.id === 'inference'}
					<img src="/work/inference.webp" alt="" />
				{:else}
					<video src="/work/{study.id}.mp4" poster="/work/{study.id}.webp" muted playsinline
						aria-hidden="true" preload="none"></video>
				{/if}
				<h2>{study.title}</h2>
				<p>{study.caption}</p>
			</a>
		{/each}
	</div>

	<section>
		<a class="specimen" href="https://docs.torx.ai/en/latest/03_bunny_graph_diffusion.html">
			<img src="/work/torx.webp" alt="" loading="lazy" />
			<em>Diffusion on the Stanford bunny ↗</em>
		</a>
		<div>
			<h2>At Extropic</h2>
			<p>
				I did ML research at <a href="https://extropic.ai/">Extropic</a>, then became a Founders’
				Associate. I’m now an advisor there.
			</p>
			<p>
				I coauthored two papers: <a href="https://arxiv.org/abs/2608.01612">A Framework for
				Stochastic Differentiable Programming</a> and <a href="https://arxiv.org/abs/2608.01615">Thermalizing
				Stochastic Programs</a>. I also worked on the <a href="https://docs.torx.ai/en/latest/examples.html">Torx
				notebooks</a>. One starts with all the probability at the tip of a rabbit’s ear.
			</p>
			<p>
				With Prime Intellect, we <a href="https://extropic.ai/writing/baby-thermo-rsi/">trained a model
				to reproduce classic ML experiments</a> from the papers that described them.
			</p>
		</div>
	</section>

	<section class="earlier">
		<div>
			<h2>Before that</h2>
			<p>
				I worked on <a href="https://gene-loop.com/">GeneLoop</a> to design DNA sequences and
				<a href="https://huggingface.co/datasets/sethmorton/dna-tiny-world">DNA Tiny World</a> to test
				what DNA models could do.
			</p>
			<p>
				I built a <a href="https://borderdashboard.com/">dashboard of wait times and freight traffic</a>
				at the California–Mexico border and presented it to the regional head of U.S. Customs and Border Protection.
			</p>
			<p>
				I led engineering at <a href="https://renavestapp.com/">Renavest</a>, where we connected
				employees with financial therapists. I also made <a href="https://backtestextender.vercel.app/">Backtest
				Extender</a> for traders and <a href="https://github.com/sethmorton/solarup">SolarUp</a> to estimate
				how much electricity a parking lot could generate.
			</p>
		</div>
		<a class="specimen" href="/blog/the_black_box_of_biology">
			<img src="/blog/the_black_box_of_biology.thumb.webp" alt="" loading="lazy" />
			<em>The Black Box of Biology ↗</em>
		</a>
	</section>
	<footer><a href="/blog">More writing →</a></footer>
</main>

<style>
	main {
		width: min(86%, 1180px);
		margin: auto;
		padding-block: 2rem 4rem;
		font: 400 clamp(1rem, 1.25vw, 1.19rem) / 1.62 var(--font-body);
	}
	nav, footer { font: 1rem / 1.5 var(--font-ui); }
	nav a, footer a { display: inline-block; padding-block: 0.65rem; }
	a { color: var(--blue); text-underline-offset: 0.2em; }
	p a { text-decoration: underline; text-decoration-color: color-mix(in srgb, currentColor 40%, transparent); }
	p a:hover { text-decoration-color: currentColor; }
	p { margin-top: 1em; text-wrap: pretty; }
	header, section { display: grid; align-items: center; }
	header { grid-template-columns: 42% 58%; margin: 0.5rem 0 2.75rem; }
	h1, h2 { font-family: var(--font-display); font-weight: 400; }
	h1 { font-size: clamp(3rem, 5.35vw, 4.65rem); line-height: 1.06; letter-spacing: -0.055em; }
	h1 em { color: var(--blue); }
	h2 { font-size: clamp(1.7rem, 2.4vw, 2.2rem); letter-spacing: -0.035em; line-height: 1.18; }
	img, video { width: 100%; object-fit: contain; mix-blend-mode: multiply; }
	:global(:root[data-night]) :is(img, video) { filter: var(--art); mix-blend-mode: screen; }
	.feature, .specimen { text-align: center; font-size: 0.92rem; }
	.feature video { aspect-ratio: 16 / 9; mask-image: linear-gradient(90deg, transparent, black 18%); }
	.feature > span { display: block; margin-left: 13%; }
	.feature:hover em, .specimen:hover em, nav a:hover, footer a:hover { text-decoration: underline; }
	.plates { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6%; }
	.plates :is(img, video) { height: clamp(150px, 15vw, 210px); margin-bottom: 1.25rem; }
	.plates h2 { font-size: clamp(1.5rem, 2.15vw, 2rem); }
	.plates a:is(:hover, :focus-visible) h2 { text-decoration: underline; text-decoration-thickness: 1px; }
	.plates p { margin-top: 0.6rem; font: 1.05rem / 1.48 var(--font-ui); color: var(--muted); }
	section { grid-template-columns: 33% 60%; gap: 7%; margin-top: 5rem; padding-top: 4rem; border-top: 1px solid var(--rule); }
	.earlier { grid-template-columns: 60% 33%; }
	.specimen img { height: 210px; margin-bottom: 1rem; }
	footer { margin-top: 3rem; }
	@media (max-width: 850px) {
		main { width: min(88%, 550px); padding-block: 1rem 2rem; }
		header, .plates, section, .earlier { grid-template-columns: 1fr; gap: 2rem; }
		header { margin: 1.5rem 0 3rem; }
		h1 { font-size: min(11.2vw, 3.8rem); }
		.feature > span { margin: 0; }
		.plates { gap: 3rem; }
		.plates :is(img, video) { height: 190px; margin-bottom: 1rem; }
		section { margin-top: 3rem; padding-top: 2.5rem; }
		.specimen { order: 1; }
	}
</style>

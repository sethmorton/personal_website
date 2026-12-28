<script lang="ts">
	import SEO from '$lib/blog/components/SEO.svelte';

	const z1Launch = 'https://www.youtube.com/watch?v=ITkoPau3k98';
	const torx = 'https://docs.torx.ai/en/latest/examples.html';

	function playVideo(video: HTMLVideoElement | null) {
		if (!video || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		video.play().catch((error) => {
			if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') throw error;
		});
	}

	function playOnEntry(event: Event & { currentTarget: HTMLAnchorElement }) {
		playVideo(event.currentTarget.querySelector('video'));
	}

	function playOnceOnReveal(video: HTMLVideoElement) {
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting && e.intersectionRatio >= 0.4)) {
					playVideo(video);
					observer.disconnect();
				}
			},
			{ threshold: [0.4] }
		);
		observer.observe(video);
		return { destroy: () => observer.disconnect() };
	}
</script>

<SEO
	title="Things I’ve done – Seth Morton"
	description="Companies, papers, films and software by Seth Morton, from a system for his own biology to thermodynamic computing."
	type="website"
	twitterCard="summary_large_image"
/>

{#snippet clip(id: string, title: string, href: string, width: number, height: number)}
	<a {href} onpointerenter={playOnEntry} onfocus={playOnEntry}>
		<video
			{width}
			{height}
			src="/work/{id}.mp4"
			poster="/work/{id}.webp"
			muted
			playsinline
			preload="none"
			aria-hidden="true"
		></video>
		<span class="caption">{title}</span>
	</a>
{/snippet}

<!-- Seth's text runs down the first column in his order. Each plate follows the paragraph it
     belongs to in the DOM and sits in the margin beside it on wide screens. -->
<main>
	<nav aria-label="Back"><a href="/">← Seth Morton</a></nav>

	<section>
		<h1>Things I’ve <em>done</em></h1>
		<p>
			Growing up, I was obsessed with solving climate change. In third grade, I sketched a flying
			machine with algae onboard to eat all the CO2 -- clearly, this would fix the problem!
			Probably from listening to too much
			<a href="https://home.wondery.com/shows/how-i-built-this"><em>How I Built This</em></a>, I
			came to this peculiar realization that I wanted to run my own business competitions. I
			envisioned pairing researchers with business people and funding teams with both a novel idea
			and a plan to turn it into better, <em>cheaper</em> technology at scale. When I was 10, I
			told my mom about my resolution to make enough money, or get into a position, where I could
			build and fund those incentive structures myself.
		</p>
		<p>
			This led to me starting my first company at 12,
			<a href="https://sethmorton.github.io/smphotography/">selling my photos online</a>. It
			didn’t end up making me a lot of money (...any money :)), but it did inspire my love of
			front-end CS. I loved starting with a blank canvas and, with just language, filling it with
			beautiful, valuable things. I went to Northeastern and managed to test into the advanced CS
			courses in my first year. For a variety of reasons, I left to study philosophy at Tufts, then
			dropped out to build in San Francisco’s biotech scene.
		</p>
		<p>
			There, I realized that biotech was <a href="/blog/the_black_box_of_biology">a black box</a>,
			and that I needed to improve our predictive models and our computation such that some entity
			could engulf the sheer complexity of biological systems. That led to my work at
			<a href="https://extropic.ai/">Extropic</a>, a thermodynamic chip company.
		</p>
		<a class="plate microscope" href="/blog/the_black_box_of_biology">
			<img src="/work/microscope.webp" width="480" height="504" alt="" />
			<span class="caption">The Black Box of Biology</span>
		</a>
		<p>
			I’ve been building and doing things for as long as I can remember. Here’s some of the work
			I’m proud of.
		</p>
		<p>
			For years I had a condition called SIBO, and it took over my life. I spent hours poring over
			research and built <a href="https://lifelogic.vercel.app/">a system</a> to solve it. To me, this
			was my calling to go into biotech — realizing how little we truly know about any biological system
			(like my own).
		</p>
	</section>

	<section aria-labelledby="extropic">
		<h2 id="extropic">At Extropic</h2>
		<p>
			I did ML research at <a href="https://extropic.ai/">Extropic</a>, then became a Founders’
			Associate. I’m now an advisor there.
		</p>
		<p>
			I’m an author on two papers:
			<a href="https://arxiv.org/abs/2608.01612"
				>A Framework for Stochastic Differentiable Programming</a
			>
			and <a href="https://arxiv.org/abs/2608.01615">Thermalizing Stochastic Programs</a>. I’m most
			proud of the <a href={z1Launch}>launch video</a>, which I made all of our visual assets for,
			and of writing and designing our <a href={torx}>Torx notebooks</a>.
		</p>
		<a class="plate bunny" href={torx}>
			<img src="/work/torx.webp" width="440" height="420" alt="" />
			<span class="caption">Diffusion on the Stanford bunny</span>
		</a>
		<a class="wide gold" href={z1Launch}>
			<video
				width="1600"
				height="684"
				src="/work/z1-launch.mp4"
				poster="/work/z1-launch.webp"
				muted
				playsinline
				preload="none"
				aria-hidden="true"
				use:playOnceOnReveal
			></video>
			<span class="caption">Z1 launch video</span>
		</a>
		<p>
			Extropic has solidified my love for building amazing visuals and figuring out the best way to
			communicate a highly complex idea to people.
		</p>
		<div class="wide strip">
			{@render clip('pursuit', 'Pursuit', 'https://netholabs-pursuit.vercel.app/', 1120, 630)}
			{@render clip(
				'nethobench',
				'Nethobench',
				'https://netholabs-pursuit.vercel.app/signal/',
				560,
				560
			)}
			<a href="/blog/the_shape_of_inference">
				<img src="/work/inference.webp" width="704" height="460" alt="" loading="lazy" />
				<span class="caption">The Shape of Inference</span>
			</a>
			{@render clip('z1t', 'Z1T', 'https://extropic.ai/writing/z1t/', 560, 560)}
		</div>
	</section>

	<section aria-labelledby="before">
		<h2 id="before">A couple things before that</h2>
		<p>
			I built a company called <a href="https://gene-loop.com/">GeneLoop</a> to help scientists
			design plasmids “at the speed of thought.” Later on, I built a dataset called
			<a href="https://huggingface.co/datasets/sethmorton/dna-tiny-world">DNA Tiny World</a> to test
			what DNA models could do. I also started
			<a href="https://www.onfluxlabs.com/">Onflux</a>, the holding company for all of my research
			building <a href="/blog/what_you_attend_to_cannot_be_static">HAWF</a> for thermodynamic chips.
		</p>
		<a class="plate hawf" href="/blog/what_you_attend_to_cannot_be_static">
			<img src="/work/hawf.webp" width="560" height="576" alt="" loading="lazy" />
			<span class="caption">Hierarchical Associative Wave Fields</span>
		</a>
		<p>
			In high school, I built a
			<a href="https://borderdashboard.com/">dashboard of wait times and freight traffic</a> at the California–Mexico
			border and presented it to the regional head of U.S. Customs and Border Protection.
		</p>
		<p>
			I joined <a href="https://renavestapp.com/">Renavest</a> as an intern after my first year of college
			and became the CTO. I hired employees, led our engineering effort, went on many sales calls, and
			learned an incredible amount.
		</p>
		<p>
			I also made <a href="https://backtestextender.vercel.app/">Backtest Extender</a> for quantitative
			traders.
		</p>
		<p>
			The two hackathon projects I’m proudest of are
			<a href="https://github.com/sethmorton/solarup">SolarUp</a> and
			<a href="https://devpost.com/software/truecaption">TrueCaption</a>. SolarUp computes the
			break-even of installing solar panels over parking lots. It was inspired by
			<a href="https://www.vox.com/videos/23890834/parking-lots-solar-land-scarcity-climate"
				>this Vox video</a
			>, and I ended up talking to the author of the paper about the idea! TrueCaption provides
			accurate captions for recorded STEM lectures. I came up with it after talking with the head
			of accessibility at Tufts, and I still love this idea.
		</p>
		<p>And of course, <a href="/blog">all my writing</a>.</p>
	</section>
</main>

<style>
	/* Everything is in em, so the page keeps its proportions from laptop to large display. */
	main {
		width: min(88%, 57em);
		margin: auto;
		padding-block: 1.75em 6em;
		font: 400 clamp(1.0625rem, 0.64rem + 0.54vw, 1.5rem) / 1.65 var(--font-body);
	}
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 17em;
		gap: 1.1em 4em;
		align-items: start;
	}
	section + section {
		margin-top: 4em;
	}
	h1,
	h2,
	p {
		grid-column: 1;
	}
	h1,
	h2 {
		font-family: var(--font-display);
		font-weight: 400;
	}
	h1 {
		margin: 0.35em 0 0.25em;
		font-size: 3.6em;
		line-height: 1.05;
		letter-spacing: -0.055em;
	}
	h1 em {
		color: var(--blue);
	}
	h2 {
		font-size: 1.8em;
		line-height: 1.2;
		letter-spacing: -0.035em;
	}
	p {
		text-wrap: pretty;
	}
	a {
		color: var(--blue);
		text-underline-offset: 0.2em;
	}
	p a {
		text-decoration: underline;
		text-decoration-color: color-mix(in srgb, currentColor 38%, transparent);
	}
	p a:hover {
		text-decoration-color: currentColor;
	}
	nav a {
		display: inline-block;
		padding-block: 0.65rem;
		font: 1rem / 1.5 var(--font-ui);
	}
	nav a:hover,
	a:is(:hover, :focus-visible) > .caption {
		text-decoration: underline;
	}
	.caption {
		display: block;
		margin-top: 0.6em;
		font: 400 0.86em / 1.4 var(--font-ui);
	}

	/* Ink plates: multiply onto the paper by day, invert and screen at night. */
	img,
	video {
		display: block;
		width: 100%;
		height: auto;
		mix-blend-mode: multiply;
	}
	:global(:root[data-night]) :is(img, video) {
		filter: var(--art);
		mix-blend-mode: screen;
	}
	.gold video,
	:global(:root[data-night]) .gold video {
		aspect-ratio: 21 / 9;
		object-fit: cover;
		filter: none;
		mix-blend-mode: normal;
	}

	.plate {
		grid-column: 2;
	}
	.microscope {
		grid-row: 2 / span 4;
		align-self: center;
	}
	.bunny {
		grid-row: 1 / span 3;
		width: 12.5em;
	}
	.hawf {
		grid-row: 2 / span 3;
	}

	.wide {
		grid-column: 1 / -1;
		margin-block: 1.25em;
	}
	/* Column widths follow each picture's aspect ratio, so the strip shares one height. */
	.strip {
		display: grid;
		grid-template-columns: 1.78fr 1fr 1.53fr 1fr;
		gap: 1.5em 2em;
		align-items: end;
	}

	@media (max-width: 900px) {
		main {
			width: min(88%, 34em);
			padding-block: 1em 4em;
		}
		section {
			grid-template-columns: minmax(0, 1fr);
		}
		h1 {
			font-size: min(3.6em, 12.5vw);
		}
		.plate {
			grid-area: auto;
			width: min(100%, 15em);
			margin-block: 0.75em;
		}
		.gold video,
		:global(:root[data-night]) .gold video {
			aspect-ratio: 16 / 9;
		}
		.strip {
			grid-template-columns: 1.65fr 1fr;
		}
	}
</style>

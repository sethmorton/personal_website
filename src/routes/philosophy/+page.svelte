<script lang="ts">
	import SEO from '$lib/blog/components/SEO.svelte';
	import GrassStudy from '$lib/lab/GrassStudy.svelte';
	import ProgressLadder from '$lib/lab/ProgressLadder.svelte';
	import GoodLifeTime from '$lib/lab/GoodLifeTime.svelte';
	import '$lib/styles/prose.css';
</script>

<SEO
	title="Personal philosophy and mission – Seth Morton"
	description="What makes a human life good? Seth Morton on human potential, agency, and a personal mission to extend healthspan and help people choose better problems."
	type="article"
/>

<main class="site-page manuscript reveal">
	<nav class="page-nav" aria-label="Back"><a class="text-link" href="/">← Home</a></nav>
	<header class="page-header">
		<h1 class="page-title">Personal philosophy</h1>
	</header>
	<article class="blog-prose">
		<p class="opening">
			I am a humanist. I believe there is something extraordinary about human potential &amp;
			expression, and to that end, something inherently valuable in expanding the possibilities of
			conscious human existence.
		</p>

		<h2 id="good-life" class="first-heading">What makes a human life good?</h2>

		<div class="rawls">
			<GrassStudy />
			<p>
				<a href="https://plato.stanford.edu/entries/well-being/#DesThe">John Rawls</a> imagines a
				brilliant man who knows every other way he could spend his life and still chooses to count
				blades of grass. Rawls argues we can't call that life irrational from the outside. Let's push
				that thought experiment further: imagine a man who cures cancer at thirty and spends the rest
				of his life counting blades of grass.
			</p>
		</div>

		<p>
			Will he have lived a happy life? Yes.<br />
			Will he have lived a moral life? Yes.<br />
			Will he have lived a good life? I don't think so.
		</p>

		<p>
			This is where I part ways with Rawls. I believe that a person can be fully informed,
			perfectly rational, deeply satisfied with their life, and even morally admirable, while
			still failing to <em>flourish</em>.
		</p>

		<p>My view here rests on two ideas:</p>

		<p>
			<strong>Aristotelian perfectionism.</strong> We should cultivate excellence in the pursuit of
			things worth caring about — developing our distinctly human capacities is intrinsically
			valuable. Once survival (see ladder below) isn't the only game we're playing, there's
			something genuinely magnificent about not only understanding the universe, but wielding it —
			uncovering its laws, building new worlds, experiencing the full range of what consciousness
			can reach, perhaps even figuring out a way to reverse entropy. I posit that if happiness can be
			intrinsically valuable, so can curiosity, discovery, and creation.
		</p>

		<p>
			<strong>Intergenerational reciprocity.</strong> We live off the work of previous generations,
			and it isn't good enough to coast on it. I can eat breakfast in ten minutes and spend the day
			trying to understand the universe. How many people had to spend their lives figuring out how
			to grow, store, and move food before I could do that? My agency today exists because of the
			progress made before me, and we owe it to future generations to keep moving humanity up the
			stages of progress:
		</p>

		<ProgressLadder />

		<p>
			I view intergenerational reciprocity as a moral duty to others: we <em>should</em> move the
			species up that ladder.<br />
			I view perfectionism as a standard for ourselves: we <em>should</em> use the freedom at step 3.
		</p>

		<h2 id="agency">Is the future up to us?</h2>

		<p>I believe that determinism is unproductive and should be avoided.</p>

		<p>
			A lot of the discourse around technology is strangely fatalistic right now. People talk about
			the singularity and RSI as if they're natural phenomena unfolding independently of human
			choices (like <a href="https://x.com/willdepue/status/2134665876716532076">Will DePue's
			Singularity Index framing</a>). They aren't.
		</p>

		<p>
			I believe the future is contingent, and we have real individual and collective agency over
			where it goes.
		</p>

		<p>
			Right now technology discourse is stuck in a weird dichotomy: either AI goes wrong and we get
			catastrophe, or it goes right and we automatically enter paradise. To me, the future seems
			more pliable than that — which is why I'm more bullish than ever on
			<a href="https://sources.news/p/patrick-john-collison-ai-openrouter-future-stripe">applied
			humanist philosophy</a>. Even if we solve alignment, scarcity, disease, and aging, technology
			won't tell us what to do next — what kind of life is worth living, what role machines should
			play in it, and what we want to build once survival isn't deciding for us.
		</p>

		<h2 id="mission">Personal mission</h2>

		<p>
			I want to help humans (including myself) realize the full extent of their potential and
			experience the infinite manifolds of the universe. This splits into two parts:
		</p>

		<p><strong>First, paying forward the intergenerational debt via upgrading our problems.</strong></p>

		<p>
			What's the point of life without something to solve?<br />
			I don't want a world without problems — I want <em>better</em> ones.
		</p>

		<p>
			My aim is to clear away the baseline ones (disease, aging, survival) so the people around me —
			and myself — get healthspan and thus more freedom over what they spend their lives solving.
			In practice, that means pushing on frontier technology with a holistic goal of extending human
			healthspan. If we could ever (and we can't) quantify a good life, time would be a massive
			contributor.
		</p>

		<GoodLifeTime />

		<p>This brings me to the second part:</p>

		<p><strong>Second, helping people and myself become directors.</strong></p>

		<p>
			A wider choice of problems means very little if people have been talked out of taking them on
			by our Anthropic overlords.
		</p>

		<p>
			<a href="https://x.com/lukeshiels/status/2133226788444598415">Luke Shiels</a> put this well
			recently: <em>"there is something really sad about a generation of unusually ambitious people
			talking themselves out of having ambitions at precisely the moment the world has become
			considerably more accommodating to them."</em>
		</p>

		<p>
			As AI increases in capability, I believe humans will converge on becoming directors. A
			director has powerful tools at their disposal — the job is deciding
			<a href="/blog/what_you_attend_to_cannot_be_static">what to attend to</a>.<span class="sn">
				<input type="checkbox" class="sn-toggle" id="education" aria-label="Side tangent on education" aria-controls="education-note" />
				<label for="education" class="sn-dot">1</label>
				<span class="sn-body" id="education-note">
					<em>Side tangent:</em> Too little thought has gone into educating people for this, since
					education has historically focused on individual implementation skills. In my
					<em>Unified Theory of Discovery</em> (coming soon), I'll dig into the properties of discovery
					and innovation — and what we need to orient future humans around developing.
				</span>
			</span>
		</p>

		<p>
			Companies will become an orchestration layer on top of many directors. To that end, I want
			to build what I call "individual incubators" — environments that give curious, ambitious
			people agency, optimism, and space to live a <em>good</em> life. Because of this, people
			management science will be fundamentally uprooted in the coming decades.
		</p>
	</article>
	<footer class="page-footer"><a class="text-link" href="/insights">Insights I’ve collected →</a></footer>
</main>

<style>
	.manuscript .page-title {
		font-size: clamp(2.5rem, 5.4vw, 3.375rem);
		font-weight: 500;
		line-height: 1.12;
		letter-spacing: -0.025em;
	}
	.opening {
		font-size: clamp(1.25rem, 2.3vw, 1.4375rem);
		font-weight: 400;
		line-height: 1.5;
		letter-spacing: -0.01em;
		color: var(--ink);
	}
	.blog-prose h2 {
		font-size: clamp(1.6rem, 2.9vw, 1.875rem);
		font-weight: 550;
		letter-spacing: -0.02em;
		line-height: 1.25;
		margin: 4.25rem 0 1.35rem;
	}
	.blog-prose h2.first-heading {
		margin-top: 3.5rem;
	}
	.rawls {
		position: relative;
	}
	@media (max-width: 760px) {
		.manuscript .page-title {
			font-size: clamp(2.5rem, 12.5vw, 3.375rem);
			letter-spacing: -0.045em;
			line-height: 1.04;
		}
		.opening {
			font-size: clamp(1.16rem, 5vw, 1.3rem);
			line-height: 1.52;
		}
		.blog-prose h2,
		.blog-prose h2.first-heading {
			margin: 3rem 0 1.2rem;
			font-size: clamp(1.6rem, 7.2vw, 1.875rem);
			line-height: 1.17;
		}
	}
</style>

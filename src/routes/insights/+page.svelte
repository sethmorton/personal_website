<script lang="ts">
	import SEO from '$lib/blog/components/SEO.svelte';
	import '$lib/styles/prose.css';
</script>

<SEO
	title="Insights I've collected – Seth Morton"
	description="Seth Morton's notes on social approval, building an identity through repeated action, dopamine, marking the passage of time, and strong opinions loosely held."
/>

<main class="site-page manuscript">
	<nav class="page-nav" aria-label="Back"><a class="text-link" href="/">← Home</a></nav>
	<header class="page-header">
		<h1 class="page-title">Insights I've collected</h1>
		<p>Here is a smorgasbord of insights I've collected in my short but lore-full life.</p>
	</header>

	<div class="blog-prose">
		<article id="social-approval">
			<p>
				I find the typical advice of not caring about what others think ridiculously stupid. We
				evolved to care about social approval for a reason: in many ways, it is
				<a href="https://doi.org/10.1037/0022-3514.68.3.518">genuinely useful and informative</a>.
				A more nuanced version of this advice is to ask two recurring questions:
			</p>
			<ul>
				<li>
					<strong>What do I care about?</strong> Which qualities, outcomes, and judgments
					actually matter to me?
				</li>
				<li>
					<strong>Whose opinion do I care about, and on what?</strong> Whose judgment do I
					respect in each of those domains?
				</li>
			</ul>
		</article>

		<article id="identity-systems">
			<p>
				I have come to view life as a game composed of nested micro and macroscopic incentive
				structures. At the macro level, competitive capitalism works when you set the right
				selective pressures. At the micro level, the pressures around you run your day-to-day
				behavior. Every organism is the product of the
				<a href="https://evolved-creatures.obliscence.com/">selective pressures that shape it</a>.
			</p>
			<p>
				Identity is the product of repeated action. If you want to become a certain kind of person,
				repeat the action – this goes for both good and bad habits. I like the
				<a href="https://jamesclear.com/how-to-stop-procrastinating">2-minute rule</a> for getting
				started.
			</p>
			<p>
				With enough motivation, you can brute-force any action. This is why the obsessively driven
				rarely need productivity hacks. However, I find self-motivation quite fickle, somewhat like a
				faulty light switch. Instead, I recommend focusing whatever scraps of self-motivation you
				have on building systems around yourself that remove the need for it. I view this as games
				you design with independent verifiers that reward good outcomes and penalize bad ones, kinda
				like an RL environment.
			</p>
		</article>

		<article id="dopamine">
			<p>
				Avoid swimming in pools of dopamine. I've noticed I like myself better out of the pool. We
				have more control over how we spend our days than we act like — I use
				<a href="https://opalapp.com/">Opal</a> and recommend it.
			</p>
		</article>

		<article id="ceremonializing">
			<p>
				Spend more time ceremonializing life — as children we have plenty of moments that mark the
				passing of time, and they make it feel tangible. As adults we stop doing this, and we
				shouldn't.
			</p>
		</article>

		<article id="strong-opinions">
			<p>
				I live by the motto "Strong opinions, loosely held." If you ask people whether they're
				open-minded, almost everyone will say yes. One of the things I find particularly beautiful
				about the Scientific Revolution is the extent to which we've been able to derive progress
				from admitting our ignorance, actively trying to prove ourselves wrong, and engaging in
				<a href="https://aeon.co/essays/science-needs-disagreement-what-makes-some-disagreement-useless">valuable disagreements</a>.<br />
				I strive to develop convictions strong enough to act on, defend, and build my life around,
				while remaining willing to abandon them the moment I have sufficient reason to believe I’m
				wrong.
			</p>
		</article>
	</div>
	<footer class="page-footer"><a class="text-link" href="/philosophy">← Philosophy &amp; mission</a></footer>
</main>

<style>
	header p {
		margin-top: 1.4rem;
		font-style: italic;
		line-height: 1.65;
		color: var(--muted);
	}
	article {
		margin-top: 3rem;
	}
	article + article::before {
		content: '';
		display: block;
		width: 3rem;
		height: 1px;
		margin: 0 auto 3rem;
		background: var(--rule);
	}
	li::marker {
		color: var(--blue);
	}
</style>

<script lang="ts">
	import SEO from '$lib/blog/components/SEO.svelte';
	import ContentLink from '$lib/components/ContentLink.svelte';
	import { draftBlogPosts, publishedBlogPosts } from '$lib/blog/posts';

	// Newest first inside each topic, and the topic with the newest essay leads the page.
	const sortedPosts = [...publishedBlogPosts].sort((a, b) => b.date.localeCompare(a.date));
	const topics = [...new Set(sortedPosts.map((post) => post.topic))];
</script>

<SEO
	title="Blog – Seth Morton"
	description="Essays by Seth Morton on AI architectures, continual learning, biology, thermodynamic computation, and how we build and discover."
	type="website"
	twitterCard="summary_large_image"
/>

<main class="site-page">
	<nav class="page-nav" aria-label="Back"><a class="text-link" href="/">← Home</a></nav>
	<header class="page-header">
		<h1 class="page-title">Writing</h1>
	</header>
	{#each topics as topic}
		<section class="topic">
			<h2>{topic}</h2>
			<ul class="entry-list">
				{#each sortedPosts.filter((post) => post.topic === topic) as post}
					<li class="illustrated-entry" style:--plate="url('/blog/{post.slug}.thumb.webp')">
						<ContentLink href={`/blog/${post.slug}`} title={post.title} date={post.date} />
					</li>
				{/each}
			</ul>
		</section>
	{/each}
	{#if draftBlogPosts.length > 0}
		<footer class="page-footer"><a class="text-link" href="/blog/drafts">Drafts →</a></footer>
	{/if}
</main>

<style>
	.topic {
		display: grid;
		grid-template-columns: 180px 1fr;
		padding-block: var(--space-section);
		border-top: 1px solid var(--rule);
	}
	.topic h2 {
		padding-top: var(--space-item);
		color: var(--muted);
		font: 400 var(--text-entry) / 1.25 var(--font-display);
	}
	@media (max-width: 760px) {
		.topic {
			grid-template-columns: 1fr;
		}
		.topic h2 {
			padding-top: 0;
		}
	}
</style>

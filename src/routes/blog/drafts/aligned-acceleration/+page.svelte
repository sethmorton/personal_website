<script lang="ts">
	import BlogPost from '$lib/blog/components/BlogPost.svelte';
	import SEO from '$lib/blog/components/SEO.svelte';
	import content from '$lib/blog/content/aligned_acceleration.txt?article';

	const editUrl =
		'https://github.com/sethmorton/personal_website/edit/main/src/lib/blog/content/aligned_acceleration.txt';
</script>

<SEO
	title="Aligned Acceleration (Draft)"
	description="Technological progress that gives people greater command over their own lives."
	type="article"
	robots="noindex, nofollow"
/>

<BlogPost
	{content}
	title="Aligned Acceleration"
	publishDate="Draft, September 2026"
	backHref="/blog"
/>
<div class="draft-tools">
	<span>Draft. Citations not yet verified.</span>
	<a href={editUrl} target="_blank" rel="noopener noreferrer">Edit draft in GitHub</a>
</div>

<style>
	.draft-tools {
		max-width: var(--reading-width);
		margin: 0 auto;
		padding: 0 24px 48px;
		display: flex;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
		color: var(--muted);
		font: var(--text-ui) / 1.5 var(--font-ui);
	}
	.draft-tools a {
		color: var(--blue);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
</style>

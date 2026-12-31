import { publishedBlogPosts } from '$lib/blog/posts';
import { selectedWriting } from '$lib/data/writing';

const selected = new Set(selectedWriting.map((post) => post.href));

/** Titles only, so the essays themselves stay out of the homepage bundle. Newest first. */
export const load = () => ({
	moreWriting: publishedBlogPosts
		.map(({ title, slug, date }) => ({ title, slug, date, href: `/blog/${slug}` }))
		.filter((post) => !selected.has(post.href))
		.sort((a, b) => b.date.localeCompare(a.date))
});

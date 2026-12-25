declare module '*.txt?article' {
	import type { Article } from '$lib/blog/render';
	const article: Article;
	export default article;
}

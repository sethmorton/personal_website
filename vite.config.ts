import { readFileSync } from 'node:fs';
import { renderArticle } from './src/lib/blog/render';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		{
			name: 'blog-articles',
			enforce: 'pre',
			load(id) {
				if (!id.endsWith('.txt?article')) return;
				const source = readFileSync(id.slice(0, -'?article'.length), 'utf8');
				return `export default ${JSON.stringify(renderArticle(source))}`;
			}
		},
		sveltekit()
	]
});

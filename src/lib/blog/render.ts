import MarkdownIt from 'markdown-it';
import katex from 'katex';
import { ANIMS } from './anim';
import { SITE_URL } from '../seo/site';

const md = new MarkdownIt({ html: true, linkify: true, typographer: true, breaks: true });
md.renderer.rules.link_open = (tokens, idx, options, _env, self) => {
	const token = tokens[idx];
	const href = token.attrGet('href') ?? '';
	if (href.startsWith(`${SITE_URL}/`)) {
		token.attrSet('href', href.slice(SITE_URL.length));
	} else if (!href.startsWith('/') && !href.startsWith('#')) {
		token.attrSet('target', '_blank');
		token.attrSet('rel', 'noopener');
	}
	return self.renderToken(tokens, idx, options);
};

const delimiters: [string, string, boolean][] = [
	['$$', '$$', true],
	['$', '$', false],
	['\\(', '\\)', false],
	['\\[', '\\]', true],
	...['equation', 'align', 'alignat', 'gather', 'CD'].map((name): [string, string, boolean] => [
		`\\begin{${name}}`,
		`\\end{${name}}`,
		true
	])
];
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const patterns = delimiters.map(([left, right, displayMode]) => ({
	pattern: new RegExp(`${escape(left)}([\\s\\S]*?)${escape(right)}`, 'g'),
	displayMode
}));

export type Article = {
	title?: string;
	segments: ({ anim: string } | { html: string })[];
};

const ARM = 88;
const swing = (degrees: number) => {
	const a = (degrees * Math.PI) / 180;
	return `${(ARM * Math.sin(a)).toFixed(1)} ${(ARM * Math.cos(a)).toFixed(1)}`;
};

/**
 * `[[pendulum: You | 1912 | -20 | 28]]`: who and when, then the last swing's angle and this one's,
 * negative toward the state. A trailing `| gold` marks an overshoot.
 */
function pendulum(marker: string) {
	const [who, when, last, now, gold] = marker.split('|').map((part) => part.trim());
	const from = Number(last);
	const to = Number(now);
	return (
		`<div class="pendulum${gold ? ' gold' : ''}" style="--from:${-from}deg;--to:${-to}deg">` +
		`<svg viewBox="-180 -6 360 108" role="img" aria-label="The pendulum is toward more ${to < 0 ? 'state' : 'market'}">` +
		`<path class="path" d="M${swing(-78)}A${ARM} ${ARM} 0 0 0 ${swing(78)}"/>` +
		`<text x="-107" y="22" text-anchor="end">More state</text><text x="107" y="22">More market</text>` +
		`<path class="trail" pathLength="1" d="M${swing(from)}A${ARM} ${ARM} 0 0 ${to > from ? 0 : 1} ${swing(to)}"/>` +
		`<g class="arm"><path d="M0 0V${ARM}"/><circle cy="${ARM}" r="7.5"/></g>` +
		`<circle class="pivot" r="2.5"/></svg>` +
		`<p><span>${md.utils.escapeHtml(who)}</span> <b>${md.utils.escapeHtml(when)}</b></p></div>`
	);
}

export function renderArticle(source: string): Article {
	const heading = source.match(/^\s*#{1,6}\s+(.+?)\s*#*\s*(?:\r?\n|$)/);
	let body = heading ? source.slice(heading[0].length).trimStart() : source;
	const formulas: string[] = [];
	for (const { pattern, displayMode } of patterns) {
		body = body.replace(pattern, (_, math: string) => {
			const index = formulas.length;
			formulas.push(katex.renderToString(math, { displayMode, throwOnError: false }));
			return `MATH_PLACEHOLDER_${index}`;
		});
	}

	let notes = 0;
	body = body.replace(/\[\[sn(-gray)?:([\s\S]*?)\]\]/g, (_, gray, text: string) => {
		const n = ++notes;
		return (
			`<span class="sn${gray ? ' sn-gray' : ''}">` +
			`<input type="checkbox" id="sn-${n}" class="sn-toggle" aria-label="Toggle sidenote ${n}" />` +
			`<label for="sn-${n}" class="sn-dot" aria-label="Toggle sidenote ${n}">${n}</label>` +
			`<span class="sn-body">${md.renderInline(text.trim())}</span></span>`
		);
	});
	// A section with no heading on the page: only the contents in the margin name it.
	body = body.replace(
		/\[\[section:\s*([^\]]+?)\s*\]\]/g,
		(_, name: string) => `<span data-section="${md.utils.escapeHtml(name)}"></span>`
	);
	body = body.replace(/\[\[pendulum:([^\]]+)\]\]/g, (_, marker: string) => pendulum(marker));
	body = body.replace(/\[\[anim:\s*([a-z]+(?:\/[a-z_]+)?)\s*\]\]/g, (_, name: string) => {
		const [group, variant] = name.split('/');
		return ANIMS[group] && (!variant || ANIMS[group].some((v) => v.name === variant))
			? `\n\n<div data-anim="${name}"></div>\n\n`
			: '';
	});
	const segments = md
		.render(body)
		.replace(/MATH_PLACEHOLDER_(\d+)/g, (_, i) => formulas[Number(i)])
		.replace(/<img /g, '<img loading="lazy" decoding="async" ')
		.split(/<div data-anim="([a-z]+(?:\/[a-z_]+)?)"><\/div>/)
		.map((part, i) => (i % 2 ? { anim: part } : { html: part }));
	return { title: heading?.[1].trim(), segments };
}

// Day or night, for the whole site: by the visitor's clock, unless they have said which with
// the moon or the sun (Sky.svelte). By day the paper warms and cools with the hours; at night
// the tokens of `[data-night]` in theme.css take over.

import './daylight.css'; // how the one goes over into the other

/** Paper through the day: the hour each tone peaks at, and its RGB. Always light. */
const TONES: [number, number[]][] = [
	[2, [0xf2, 0xef, 0xe6]], // late night: quiet warm stone
	[8.5, [0xf8, 0xf7, 0xf1]], // morning: crisp cool alabaster
	[14, [0xf7, 0xf5, 0xec]], // afternoon: warm ivory, the plate's own paper
	[19.5, [0xf5, 0xf1, 0xe4]] // evening: warm parchment
];

/** The paper colour at `date`'s local time, eased (cosine) between the tones either side. */
function paperTone(date: Date, tones: typeof TONES) {
	const h = date.getHours() + date.getMinutes() / 60;
	let i = tones.length - 1;
	while (i > 0 && tones[i][0] > h) i--;
	if (tones[i][0] > h) i = tones.length - 1; // before the first tone: still the last one's night
	const [from, a] = tones[i],
		[to, b] = tones[(i + 1) % tones.length];
	const f = ((h - from + 24) % 24) / ((to - from + 24) % 24);
	const u = (1 - Math.cos(Math.PI * f)) / 2;
	return `rgb(${a.map((v, c) => Math.round(v + (b[c] - v) * u)).join(' ')})`;
}

/** What the visitor chose, or else whether it is dark out: 19:30 to 6:00. */
function nightAt(date: Date) {
	let chosen: string | null = null;
	try {
		chosen = localStorage.getItem('light');
	} catch {
		// storage is off: the clock decides
	}
	const h = date.getHours() + date.getMinutes() / 60;
	return chosen ? chosen === 'night' : h >= 19.5 || h < 6;
}

function light(night: boolean, paper: string) {
	const root = document.documentElement;
	root.toggleAttribute('data-night', night);
	if (night) root.style.removeProperty('--paper');
	else root.style.setProperty('--paper', paper);
}

/** Lights the page before first paint, so it opens as it will stay: an inline script's source. */
export const lightScript = () =>
	`(()=>{const d=new Date();(${light})((${nightAt})(d),(${paperTone})(d,${JSON.stringify(TONES)}))})()`;

export const isNight = () => document.documentElement.hasAttribute('data-night');

/** Drawings in the page's colours: each is redrawn when they change, before the change shows. */
export const onLight = new Set<() => unknown>();

/** The homepage's part in it: a seed is carried from the old drawing to the new (inkNeurons.ts). */
export type Passage = {
	/** Before the light changes, the seed comes off. */
	leave(): Promise<void>;
	/** The light is on its way across, and the seed with it. */
	cross(): void;
	/** Nothing is on its way any more. */
	end(): void;
};
let passage: Passage | undefined;
let sweep: ViewTransition | undefined;
/** The homepage takes part while it is there; the result withdraws it. */
export function onTurn(p: Passage) {
	passage = p;
	return () => {
		if (passage === p) {
			passage = undefined;
			sweep?.skipTransition();
		}
		p.end();
	};
}

/** While the light is changing: whether it is to be night. */
let goal: boolean | undefined;

/**
 * Lights the page for now. Between day and night it fades across, or on the homepage is blown
 * across (daylight.css). Asked again meanwhile, it makes haste and then goes back.
 */
export async function relight() {
	if (goal !== undefined) {
		passage?.end();
		sweep?.skipTransition();
		return;
	}
	try {
		do {
			const now = new Date();
			goal = nightAt(now);
			await turnTo(goal, now);
		} while (nightAt(new Date()) !== isNight());
	} finally {
		goal = undefined;
	}
}

async function turnTo(night: boolean, now: Date) {
	const root = document.documentElement;
	const change = async () => {
		light(night, paperTone(now, TONES));
		await Promise.all([...onLight].map((redraw) => redraw()));
	};
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
	if (night === isNight() || !document.startViewTransition || document.hidden || still)
		return change();
	const home = passage;
	if (home) {
		await home.leave();
		// Meanwhile it may have been taken back, or the homepage left.
		if (nightAt(new Date()) !== night) return home.end();
		if (home !== passage) return change();
	}
	if (home && innerWidth > 760) {
		const text = document.querySelector(night ? '[data-title]' : '[data-intro]')!;
		const edge = text.getBoundingClientRect();
		root.style.setProperty('--ink-edge', `${night ? edge.left : edge.right}px`);
	}
	root.dataset.turning = !home ? 'fade' : night ? 'night' : 'day';
	const off = new AbortController();
	addEventListener('click', through, { capture: true, signal: off.signal });
	const turning = (sweep = document.startViewTransition(change));
	turning.ready.then(
		() => home?.cross(),
		() => home?.end()
	);
	try {
		await turning.finished;
	} finally {
		sweep = undefined;
		off.abort();
		delete root.dataset.turning;
		root.style.removeProperty('--ink-edge');
	}
}

/**
 * While the light is changing the page is a picture of itself, and a click lands on the root:
 * it is passed on to the link or button that is there.
 */
function through(e: MouseEvent) {
	if (e.target !== document.documentElement) return;
	const { clientX: x, clientY: y } = e;
	const hit = [...document.querySelectorAll('a[href], button')].find(
		(el) =>
			getComputedStyle(el).pointerEvents !== 'none' &&
			[...el.getClientRects()].some(
				(r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
			)
	);
	if (!hit) return;
	e.stopImmediatePropagation();
	hit.dispatchEvent(new MouseEvent('click', e));
}

/** Night to day, or back: kept from now on, whatever the hour. */
export function turn() {
	const night = !(goal ?? isNight());
	localStorage.setItem('light', night ? 'night' : 'day');
	if (goal !== undefined) goal = night;
	relight();
}

// Day or night, for the whole site: by the visitor's clock, unless they have said which with
// the moon or the sun (Sky.svelte). By day the paper warms and cools with the hours; at night
// the tokens of `[data-night]` in theme.css take over.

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

/** Lights the page for now. Between day and night it fades across (+layout.svelte). */
export function relight() {
	const root = document.documentElement,
		now = new Date(),
		night = nightAt(now);
	const change = async () => {
		light(night, paperTone(now, TONES));
		await Promise.all([...onLight].map((redraw) => redraw()));
	};
	if (night === isNight() || !document.startViewTransition || document.hidden) return void change();
	root.dataset.turning = '';
	const done = () => delete root.dataset.turning;
	document.startViewTransition(change).finished.then(done, done);
}

/** Night to day, or back: kept from now on, whatever the hour. */
export function turn() {
	localStorage.setItem('light', isNight() ? 'day' : 'night');
	relight();
}

// What changes on the homepage ink over time (used by inkNeurons.ts): the paper's tone
// through the day, how well worn each essay's path is, and the spines it sprouts when read.

import type { Flat } from './ink';

/** Paper through the day: the hour each tone peaks at, and its RGB. Always light. */
const TONES: [number, number[]][] = [
	[2, [0xf2, 0xef, 0xe6]], // late night: quiet warm stone
	[8.5, [0xf8, 0xf7, 0xf1]], // morning: crisp cool alabaster
	[14, [0xf7, 0xf5, 0xec]], // afternoon: warm ivory, the plate's own paper
	[19.5, [0xf5, 0xf1, 0xe4]] // evening: warm parchment
];

/** The paper colour at `date`'s local time, eased (cosine) between the tones either side. */
export function paperTone(date: Date, tones = TONES) {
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
/** Sets the paper before first paint, so the page opens on it: an inline script's source. */
export const paperScript = () =>
	`document.documentElement.style.setProperty('--paper',(${paperTone})(new Date(),${JSON.stringify(TONES)}))`;

const STORE = 'ink-paths';
const HALF_LIFE = 21 * 864e5; // learned paths fade over weeks

/** Learned path strength (0..1) of each of `n` essays, decayed by time since the last visit. */
export function recall(n: number) {
	let kept: { w: number[]; t: number } = { w: [], t: 0 };
	try {
		kept = JSON.parse(localStorage.getItem(STORE) ?? '') ?? kept;
	} catch {
		// nothing kept, or not ours: a first visit
	}
	const f = 0.5 ** ((Date.now() - kept.t) / HALF_LIFE);
	return Array.from({ length: n }, (_, i) => (kept.w?.[i] ?? 0) * f);
}
export const remember = (w: number[]) =>
	localStorage.setItem(STORE, JSON.stringify({ w, t: Date.now() }));

/**
 * A dendritic spine: a fine twig with a bead at its tip, at fraction `t` along segment `seg`
 * (points seg, seg + 1), leaning away from the soma on side `side`; plate px sizes.
 */
export type Spine = {
	seg: number;
	t: number;
	side: number;
	out: number;
	len: number;
	bead: number;
	ink: number;
};
/** Spines an essay's branch can grow at most: enough to see it learn, never a thicket. */
const CAP = 26;
const SPROUT_MS = 1100;

/**
 * Where each essay's branch sprouts its spines, in the order they appear: seeded per essay
 * along its own outer fibres (clear of the soma's stipple and its essay dot), so they are
 * the same on every visit. `termD[i]` is essay i's dot distance from the soma.
 */
export function spineSites(f: Flat, termD: number[]): Spine[][] {
	return termD.map((D, essay) => {
		let seed = (essay + 1) * 0x9e3779b1;
		// mulberry32
		const rand = () => {
			seed = (seed + 0x6d2b79f5) | 0;
			let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
			r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
			return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
		};
		const segs: number[] = [];
		for (let s = 0; s + 1 < f.start.length; s++)
			for (let i = f.start[s]; i < f.start[s + 1] - 1; i++)
				if (f.b[i] === essay && f.d[i] > 220 && f.d[i] < D - 60) segs.push(i);
		const n = Math.min(CAP, segs.length);
		for (let k = 0; k < n; k++) {
			const j = k + Math.floor(rand() * (segs.length - k));
			[segs[k], segs[j]] = [segs[j], segs[k]];
		}
		return segs.slice(0, n).map((seg) => ({
			seg,
			t: 0.2 + 0.6 * rand(),
			side: rand() < 0.5 ? -1 : 1,
			out: f.d[seg + 1] >= f.d[seg] ? 1 : -1,
			len: 10 + 14 * rand(),
			bead: 1.4 + 1.1 * rand(),
			ink: Math.min(1, f.a[seg] + 0.45)
		}));
	});
}

/** How many spines show at learned strength `v` (0..1): a few from the first hover on. */
export const spineCount = (v: number) => (v > 0 ? Math.min(CAP, 5 + Math.round(v * (CAP - 5))) : 0);

/**
 * Draws each essay's first spineCount(learned[e]) spines on their segments' current
 * positions `xy` (canvas px; so they sway with their fibre), `k` canvas px per plate px.
 * `born[e]` holds when each shown spine appeared (a new one grows in over SPROUT_MS at `now`;
 * `instant` skips that).
 */
export function drawSpines(
	ctx: CanvasRenderingContext2D,
	colors: string[],
	sites: Spine[][],
	born: number[][],
	learned: number[],
	xy: Float32Array,
	k: number,
	now: number,
	instant: boolean
) {
	ctx.globalCompositeOperation = 'darken';
	ctx.lineCap = 'round';
	ctx.lineWidth = Math.max(1.0, 1.05 * k);
	const top = colors.length - 1;
	sites.forEach((list, e) => {
		const n = Math.min(list.length, spineCount(learned[e]));
		let added = 0;
		while (born[e].length < n) born[e].push(now + added++ * 55);
		for (let i = 0; i < n; i++) {
			const s = list[i];
			const g = instant ? 1 : Math.min(1, Math.max(0, (now - born[e][i]) / SPROUT_MS));
			if (g <= 0) continue;
			const grown = g * (2 - g);
			const a = 2 * s.seg;
			const dx = xy[a + 2] - xy[a],
				dy = xy[a + 3] - xy[a + 1],
				L = Math.hypot(dx, dy) || 1;
			// Along the fibre away from the soma, turned 60° to one side.
			const ux = (dx / L) * s.out,
				uy = (dy / L) * s.out,
				sn = 0.866 * s.side;
			const vx = ux * 0.5 - uy * sn,
				vy = uy * 0.5 + ux * sn;
			const x = xy[a] + dx * s.t,
				y = xy[a + 1] + dy * s.t,
				len = s.len * k * grown;
			ctx.strokeStyle = ctx.fillStyle = colors[Math.round(s.ink * top)];
			ctx.beginPath();
			ctx.moveTo(x, y);
			ctx.quadraticCurveTo(
				x + (vx * 0.5 + ux * 0.2) * len,
				y + (vy * 0.5 + uy * 0.2) * len,
				x + vx * len,
				y + vy * len
			);
			ctx.stroke();
			ctx.beginPath();
			ctx.arc(x + vx * len, y + vy * len, s.bead * k * grown, 0, Math.PI * 2);
			ctx.fill();
		}
	});
}

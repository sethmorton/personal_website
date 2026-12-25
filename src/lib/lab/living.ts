// What changes on the homepage ink over time (used by inkNeurons.ts): how well worn each
// essay's path is, and the spines it sprouts when read.

import { APART, type Ink } from './inkGl';
import type { PlateMeta } from './plate.worker';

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
export const SPROUT_MS = 1100;
const OLD = -1e4; // a spine has its own growth, not the tips' (`Births`)

/** Where spine `s` has got to when `grown` (0..1) of its length is out, on points laid out at `xy`. */
function tipOf(xy: Float32Array, s: Spine, grown: number) {
	const a = 2 * s.seg,
		dx = xy[a + 2] - xy[a],
		dy = xy[a + 3] - xy[a + 1],
		L = Math.hypot(dx, dy) || 1;
	// Along the fibre away from the soma, turned 60° to one side.
	const ux = (dx / L) * s.out,
		uy = (dy / L) * s.out,
		sn = 0.866 * s.side;
	return [
		xy[a] + dx * s.t + (ux * 0.5 - uy * sn) * s.len * grown,
		xy[a + 1] + dy * s.t + (uy * 0.5 + ux * sn) * s.len * grown
	];
}
const ROOM = 6; // plate px a spine's bead keeps from other ink, and its middle half that
const STUB = 8; // plate px: a stroke shorter than this has no spines
const FAR = 60; // ...and beyond this no line between two points comes near it
/** Whether the tip and middle of a spine clear the ink already on the page. */
function hasRoom({ at, w }: PlateMeta, starts: Set<number>, s: Spine) {
	const [x, y] = tipOf(at, s, 1),
		[mx, my] = tipOf(at, s, 0.6);
	for (let i = 0; i < at.length / 2; i++) {
		// A stroke's point stands for the line to the next one, a dot for itself.
		const j = i + 1 < w.length && !starts.has(i + 1) ? i + 1 : i;
		const ax = at[2 * i],
			ay = at[2 * i + 1];
		if (Math.abs(ax - x) > FAR || Math.abs(ay - y) > FAR) continue;
		const dx = at[2 * j] - ax,
			dy = at[2 * j + 1] - ay;
		const away = (px: number, py: number) => {
			const u = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1),
				v = Math.min(1, Math.max(0, u));
			return Math.hypot(ax + dx * v - px, ay + dy * v - py);
		};
		if (away(x, y) < ROOM || away(mx, my) < ROOM / 2) return false;
	}
	return true;
}

/**
 * Where each essay's branch sprouts its spines, in the order they appear: seeded per essay
 * along its own outer fibres (clear of the soma's stipple, its essay dot and what the tree
 * leaves out). The standing tree bends some limbs close together: check the room
 * between them after the bend, still in plate px.
 */
export function spineSites(f: PlateMeta, tree: Float32Array[] | undefined, k: number): Spine[][] {
	const tips: number[][] = [],
		starts = new Set(f.start);
	if (tree) {
		const at = new Float32Array(f.at.length);
		for (let i = 0; i < tree[0].length; i++) at[i] = tree[0][i] / k;
		for (let i = 0; i < tree[1].length; i++) at[tree[0].length + i] = tree[1][i] / k;
		f = { ...f, at };
	}
	// A gap between beads alone can still leave two stems crossing.
	const clear = (s: Spine, g: number) => {
		const [x, y] = tipOf(f.at, s, g);
		return tips.every(([tx, ty]) => Math.hypot(tx - x, ty - y) >= ROOM);
	};
	return f.termD.map((D, essay) => {
		let seed = (essay + 1) * 0x9e3779b1;
		// mulberry32
		const rand = () => {
			seed = (seed + 0x6d2b79f5) | 0;
			let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
			r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
			return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
		};
		const segs: number[] = [];
		for (let s = 0; s + 1 < f.start.length; s++) {
			if (Math.abs(f.d[f.start[s + 1] - 1] - f.d[f.start[s]]) < STUB) continue;
			for (let i = f.start[s]; i < f.start[s + 1] - 1; i++)
				if (f.b[i] === essay && f.d[i] > 220 && f.d[i] < D - 60 && !f.pruned[i] && !f.pruned[i + 1])
					segs.push(i);
		}
		for (let k = 0; k < segs.length; k++) {
			const j = k + Math.floor(rand() * (segs.length - k));
			[segs[k], segs[j]] = [segs[j], segs[k]];
		}
		const spines: Spine[] = [];
		for (const seg of segs) {
			const spine = {
				seg,
				t: 0.2 + 0.6 * rand(),
				side: rand() < 0.5 ? -1 : 1,
				out: f.d[seg + 1] >= f.d[seg] ? 1 : -1,
				len: 10 + 14 * rand(),
				bead: 1.4 + 1.1 * rand(),
				ink: Math.min(1, f.a[seg] + 0.45)
			};
			if (tree && !clear(spine, 0)) continue;
			const free = [spine, { ...spine, side: -spine.side }].find(
				(s) => (!tree || clear(s, 0.5)) && clear(s, 1) && hasRoom(f, starts, s)
			);
			if (!free) continue;
			tips.push(tipOf(f.at, free, 1));
			if (tree) tips.push(tipOf(f.at, free, 0), tipOf(f.at, free, 0.5));
			if (spines.push(free) === CAP) break;
		}
		return spines;
	});
}

/** How many spines show at learned strength `v` (0..1): a few from the first hover on. */
export const spineCount = (v: number) => (v > 0 ? Math.min(CAP, 5 + Math.round(v * (CAP - 5))) : 0);

/**
 * Each essay's first spineCount(learned[e]) spines as instances on their segments at `xy` (css
 * px, `k` per plate px), swaying with their fibre. `born[e]` holds when each shown spine
 * appeared (a new one grows in over SPROUT_MS at `now`; `instant` skips that).
 */
export function spineInk(
	{ sway }: PlateMeta,
	sites: Spine[][],
	born: number[][],
	learned: number[],
	xy: Float32Array,
	k: number,
	now: number,
	instant: boolean
): Ink {
	const pieces: number[] = [],
		dots: number[] = [];
	const wide = Math.max(1, 1.05 * k) / k;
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
				len = s.len * k * grown,
				cx = x + (vx * 0.5 + ux * 0.2) * len,
				cy = y + (vy * 0.5 + uy * 0.2) * len,
				tx = x + vx * len,
				ty = y + vy * len,
				free = sway[s.seg];
			// A piece runs between midpoints, so its outer points are the ends mirrored in the middle.
			pieces.push(2 * x - cx, 2 * y - cy, cx, cy, 2 * tx - cx, 2 * ty - cy, wide, wide);
			pieces.push(s.ink, s.ink, 0, 0, free, free, free, APART, OLD, OLD, OLD, wide, s.ink);
			dots.push(tx, ty, s.bead * grown, s.ink, 0, free, APART, 0, OLD);
		}
	});
	return { pieces: Float32Array.from(pieces), dots: Float32Array.from(dots) };
}

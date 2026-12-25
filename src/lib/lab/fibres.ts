// How the traced plate hangs together as one growing thing: which bit of ink each bit grew
// from, how long a growing tip takes to get there, and the line each essay's branch follows
// (worked out once in plate.worker.ts; used by grow.ts and nerve.ts).

import { SOMA, type Flat } from './ink.ts';

/**
 * Nodes are the stroke points, then the dots. `reach` is how far a tip has travelled when it
 * gets to each (plate px, stretched where growth is slow). `paths[i]` lists the nodes of essay
 * i's own branch, from where it leaves the shared trunk to its dot, and `foot` how far along
 * that line (0..1) each node of the branch sits, side twigs at the place they sprout from.
 */
export type Fibres = { reach: Float32Array; foot: Float32Array; paths: Uint32Array[] };

const CELL = 16; // plate px of the search grid

/**
 * Each heading out of the soma has its own pace, and growth surges and stalls on the way (the
 * phases are chosen so the essays are still reached in the order of their branches' lengths).
 */
const drag = (x: number, y: number) =>
	1 +
	0.3 * Math.sin(10 * Math.atan2(y - SOMA[1], x - SOMA[0]) + 3.6) +
	0.28 * Math.sin(x / 47 + 0.5) * Math.sin(y / 39 + 5.5) +
	0.2 * Math.sin((x - y) / 27);

/** `at` holds every node's plate px position. */
export function connect(f: Flat, at: Float32Array): Fibres {
	const points = f.w.length,
		n = points + f.term.length;
	const d = (i: number) => (i < points ? f.d[i] : f.dots[(i - points) * 7 + 5]);
	const b = (i: number) => (i < points ? f.b[i] : f.dots[(i - points) * 7 + 6]);
	const stroke = new Uint8Array(points); // 1: a stroke starts here
	for (let s = 0; s + 1 < f.start.length; s++) stroke[f.start[s]] = 1;

	const grid = new Map<number, number[]>();
	const cell = (x: number, y: number) => Math.floor(y / CELL) * 4096 + Math.floor(x / CELL);
	for (let i = 0; i < n; i++) {
		const c = cell(at[2 * i], at[2 * i + 1]);
		const list = grid.get(c);
		if (list) list.push(i);
		else grid.set(c, [i]);
	}
	/** The ink node i grew from: nearer the soma by about as much as it is away from i. */
	const parentOf = (i: number) => {
		if (i < points) {
			if (!stroke[i] && f.d[i - 1] < f.d[i]) return i - 1;
			if (i + 1 < points && !stroke[i + 1] && f.d[i + 1] < f.d[i]) return i + 1;
		}
		const x = at[2 * i],
			y = at[2 * i + 1];
		for (const ring of [1, 3]) {
			let best = -1,
				least = Infinity;
			for (let gy = -ring; gy <= ring; gy++)
				for (let gx = -ring; gx <= ring; gx++)
					for (const j of grid.get(cell(x + gx * CELL, y + gy * CELL)) ?? []) {
						const back = d(i) - d(j);
						if (back <= 0) continue;
						const away = Math.hypot(at[2 * j] - x, at[2 * j + 1] - y);
						const cost = away + Math.abs(back - away) / 2;
						if (cost < least) (least = cost), (best = j);
					}
			if (best >= 0) return best;
		}
		return -1;
	};
	const parent = Int32Array.from({ length: n }, (_, i) => parentOf(i));

	const outward = Uint32Array.from({ length: n }, (_, i) => i).sort((p, q) => d(p) - d(q));
	const reach = new Float32Array(n);
	for (const i of outward) {
		const p = parent[i],
			slow = drag(at[2 * i], at[2 * i + 1]);
		reach[i] = p < 0 ? d(i) : reach[p] + (d(i) - d(p)) * slow;
	}

	const foot = new Float32Array(n).fill(-1);
	const essays = Math.max(...f.term) + 1;
	const paths = Array.from({ length: essays }, (_, e) => {
		const path: number[] = [];
		for (let i = points + f.term.indexOf(e); i >= 0 && b(i) === e; i = parent[i]) path.push(i);
		path.reverse();
		const from = d(path[0]),
			to = d(path[path.length - 1]);
		for (const i of path) foot[i] = (d(i) - from) / (to - from);
		return Uint32Array.from(path);
	});
	for (const i of outward)
		if (foot[i] < 0) foot[i] = parent[i] < 0 ? 0 : Math.max(0, foot[parent[i]]);
	return { reach, foot, paths };
}

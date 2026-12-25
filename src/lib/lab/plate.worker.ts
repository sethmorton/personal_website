// Prepares the ink plate off the main thread. It fetches and decodes the trace once, sends the
// per-point attributes the drawing needs, and for every layout warps each point once
// (thin-plate spline).

import {
	decode,
	flatten,
	isPruned,
	rigidTps,
	swayWeights,
	type Flat,
	type Packed,
	type Trace,
	type Warp
} from './ink';
import { connect, type Fibres } from './fibres';

/** Warp in plate px: a rigid-cell TPS (desktop) or a plain crop window scaled by k (phones). */
export type PlateWarp =
	| { src: number[][]; dst: number[][]; cells: number[][] }
	| { x0: number; y0: number };
export type PlateRequest =
	| { type: 'load'; url: string }
	/** `k`: css px per plate px. */
	| { type: 'warp'; id: number; k: number; warp: PlateWarp };
/**
 * The flattened plate plus each essay dot (plate px) and its distance along the fibres from
 * the soma, how freely each point (`sway`) and dot (`dotSway`) may move, and how the fibres
 * grow (`fibres`).
 */
export type PlateMeta = Flat & {
	type: 'meta';
	W: number;
	H: number;
	plateDots: number[][];
	termD: number[];
	sway: Float32Array;
	dotSway: Float32Array;
	fibres: Fibres;
	/** Where each point, then each dot, is on the plate (px). */
	at: Float32Array;
	/** 1 for each point, then each dot, the tree is drawn without. */
	pruned: Uint8Array;
};
/** The trace could not be fetched or read. */
export type PlateFailed = { type: 'failed' };
/** Every stroke point and dot in css px. */
export type PlateWarped = { type: 'warped'; id: number; xy: Float32Array; dotXY: Float32Array };

let trace: Trace | undefined;

addEventListener('message', async (e: MessageEvent<PlateRequest>) => {
	const m = e.data;
	if (m.type === 'load') {
		let t: Trace;
		try {
			t = trace = decode((await (await fetch(m.url)).json()) as Packed);
		} catch {
			return postMessage({ type: 'failed' } satisfies PlateFailed);
		}
		const plateDots = t.terminals.map(([x, y]) => [x * t.W, y * t.H]);
		const sway = swayWeights(t, plateDots);
		const flat = flatten(t);
		const at = Float32Array.from([
			...t.strokes.flatMap((s) => s.pts.map((v, i) => v * (i % 2 ? t.H : t.W))),
			...t.dots.flatMap(([x, y]) => [x * t.W, y * t.H])
		]);
		const meta: PlateMeta = {
			type: 'meta',
			W: t.W,
			H: t.H,
			plateDots,
			termD: t.terminals.map(([, , d]) => d),
			...flat,
			sway: sway.pts,
			dotSway: sway.dots,
			at,
			fibres: connect(flat, at),
			pruned: Uint8Array.from({ length: at.length / 2 }, (_, i) =>
				Number(isPruned(at[2 * i], at[2 * i + 1]))
			)
		};
		postMessage(meta);
		return;
	}
	const t = trace;
	if (!t) return;
	const { warp, k } = m;
	const map: Warp =
		'src' in warp
			? rigidTps(warp.src, warp.dst, warp.cells, k)
			: (x, y) => [(x - warp.x0) * k, (y - warp.y0) * k];
	const xy = new Float32Array(t.strokes.reduce((s, st) => s + st.pts.length, 0));
	let p = 0;
	for (const s of t.strokes)
		for (let i = 0; i < s.pts.length; i += 2) {
			const [x, y] = map(s.pts[i] * t.W, s.pts[i + 1] * t.H);
			xy[p++] = x;
			xy[p++] = y;
		}
	const dotXY = new Float32Array(t.dots.length * 2);
	t.dots.forEach(([x, y], i) => dotXY.set(map(x * t.W, y * t.H), i * 2));

	const done: PlateWarped = { type: 'warped', id: m.id, xy, dotXY };
	postMessage(done, { transfer: [xy.buffer, dotXY.buffer] });
});

// Paints the static ink plate off the main thread. It fetches and decodes the trace once,
// sends the per-point attributes the overlay needs, and for every layout warps each point
// once (thin-plate spline), draws the plate into an OffscreenCanvas and hands back the
// bitmap plus the warped points.

import {
	clearPaper,
	decode,
	dotPieces,
	fillDots,
	flatten,
	inkColors,
	pieces,
	rigidTps,
	strokePieces,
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
	| {
			type: 'paint';
			id: number;
			w: number;
			h: number;
			dpr: number;
			/** Canvas px per plate px. */
			k: number;
			warp: PlateWarp;
			/** Fade this many px at the top and bottom into the paper (phone figure), or 0. */
			feather: number;
			/** Text line boxes [x, y, w, h] in canvas px to keep clear of ink. */
			halo: number[][];
			/** Width multiplier per main-cell terminal 0..4 and 5 (other fibres). */
			boost: number[];
			/** Leave out everything that sways: the overlay draws it, moving. */
			sway: boolean;
			/** Draw the five essay dots (phones leave them out: the essays sit below the figure). */
			terminals: boolean;
	  };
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
};
/** The trace could not be fetched or read. */
export type PlateFailed = { type: 'failed' };
export type PlatePainted = {
	type: 'plate';
	id: number;
	bitmap: ImageBitmap;
	xy: Float32Array;
	dotXY: Float32Array;
};

let trace: Trace | undefined;
let meta: PlateMeta | undefined;
let colors: string[] = [];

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
		colors = inkColors(t.pal);
		meta = {
			type: 'meta',
			W: t.W,
			H: t.H,
			plateDots,
			termD: t.terminals.map(([, , d]) => d),
			...flat,
			sway: sway.pts,
			dotSway: sway.dots,
			fibres: connect(flat, at)
		};
		postMessage(meta);
		return;
	}
	const t = trace,
		f = meta;
	if (!t || !f) return;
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

	const canvas = new OffscreenCanvas(Math.round(m.w * m.dpr), Math.round(m.h * m.dpr));
	const g = canvas.getContext('2d')!;
	g.setTransform(m.dpr, 0, 0, m.dpr, 0, 0);
	g.globalCompositeOperation = 'darken';
	strokePieces(
		g,
		colors,
		pieces(f, k, m.boost, (i) => !m.sway || f.sway[i] === 0),
		xy
	);
	const still = (j: number) => (!m.sway || f.dotSway[j] === 0) && (m.terminals || f.term[j] < 0);
	fillDots(g, colors, dotPieces(f, still), f.dots, dotXY, k);
	clearPaper(g, m.w, m.h, m.halo, m.feather);
	const bitmap = canvas.transferToImageBitmap();
	const done: PlatePainted = { type: 'plate', id: m.id, bitmap, xy, dotXY };
	postMessage(done, { transfer: [bitmap, xy.buffer, dotXY.buffer] });
});

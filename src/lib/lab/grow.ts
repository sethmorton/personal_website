// The cell growing in. A finished plate is shown through a mask that follows the fibres, so
// what has grown is the settled drawing's own pixels and there is nothing to hand over at the
// end: the mask just stops hiding anything. Only the growing tips are drawn afresh each frame,
// hair-thin and feeling their way, swelling onto their place until the mask takes them.

import type { Fibres } from './fibres';
import { dotPieces, pieces, type Flat } from './ink';
import type { Branch } from './nerve';

const SWELL = 480; // ms from a hairline at the tip to the fibre's full width
const BUD = 260; // ms a dot takes to fill
const BLOOM = 420; // ...and an essay's dot
const WANDER = 5; // plate px a tip strays from its path before it settles
const SPAN = 120; // ms by which one curve piece's ends may differ

/** When a tip reaches each stroke point and each dot, ms on the clock `Growth.step` is given. */
export type Births = { pts: Float32Array; dots: Float32Array };

const clamp = (v: number) => Math.min(Math.max(v, 0), 1);
const easeOut = (u: number) => 1 - (1 - u) ** 2;

const ARRIVED = 1950; // ms after first paint by which the last branch reaches its essay...
const GROW_MS = [900, 1650]; // ...growing for no less and no more than this
/** Ms after first paint: a cell starting later than this keeps no essay waiting... */
export const LATE = 1400;
/** ...and by then they have come out by themselves (the delay of `come` in ink.css). */
export const GAVE_UP = 2300;
export const sincePaint = () =>
	performance.now() - (performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0);

/**
 * The cell body is there within a few frames, then its tips set out, slowly at first and
 * slowing again as they arrive: the last essay is reached soon after first paint, which was
 * `since` ms ago.
 */
export function arrivalBirths({ reach, paths }: Fibres, points: number, since: number): Births {
	const BODY = 85, // plate px
		BODY_MS = 200,
		REST_MS = 90;
	const ms = Math.min(Math.max(ARRIVED - since, GROW_MS[0]), GROW_MS[1]);
	const last = Math.max(...paths.map((p) => reach[p[p.length - 1]]));
	const start = BODY_MS + REST_MS;
	const all = reach.map((r) => {
		if (r < BODY) return (r / BODY) * BODY_MS;
		const u = (r - BODY) / (last - BODY);
		return start + (ms - start) * (u + 0.085 * Math.sin(2 * Math.PI * u));
	});
	return { pts: all.subarray(0, points), dots: all.subarray(points) };
}

/** Everything grown already but the branch of essay `e`, which is away on its essay's page. */
function withoutBranch(f: Flat, e: number): Births {
	const when = (b: number) => (b === e ? 1e9 : -1e9);
	return {
		pts: Float32Array.from(f.b, when),
		dots: Float32Array.from(f.term, (_, j) => when(f.dots[j * 7 + 6]))
	};
}

/** Where a plate is being drawn: css px size, device px per css px, css px per plate px. */
export type View = { w: number; h: number; dpr: number; k: number };
type Ctx = CanvasRenderingContext2D;

/** Draws all of `plate` on `ctx`, device px for device px. */
export function put(ctx: Ctx, plate: CanvasImageSource) {
	ctx.save();
	ctx.resetTransform();
	ctx.globalCompositeOperation = 'copy';
	ctx.drawImage(plate, 0, 0);
	ctx.restore();
}

export class Growth {
	private mask: Ctx;
	// Curve pieces (point triples, `key` as in ink.ts pieces()) and dots, in the order they finish.
	private piece: Uint32Array;
	private key: Uint16Array;
	private from: Float32Array;
	private to: Float32Array;
	private dot: Uint32Array;
	private ink: Uint8Array;
	private grown = 0;
	private filled = 0;

	constructor(
		private f: Flat,
		private view: View,
		boost: number[],
		private xy: Float32Array,
		private dotXY: Float32Array,
		private births: Births,
		/** Whether the essay dots are part of this drawing. */
		terminals: boolean
	) {
		const canvas = document.createElement('canvas');
		canvas.width = Math.round(view.w * view.dpr);
		canvas.height = Math.round(view.h * view.dpr);
		this.mask = canvas.getContext('2d')!;
		this.mask.scale(view.dpr, view.dpr);
		this.mask.lineCap = 'round';

		const { pts, dots } = births;
		const list: [number, number, number, number, number, number][] = [];
		for (const [key, at] of pieces(f, view.k, boost, () => true))
			for (let n = 0; n < at.length; n += 3) {
				const [a, b, c] = [at[n], at[n + 1], at[n + 2]];
				const u = (pts[a] + pts[b]) / 2,
					v = (pts[b] + pts[c]) / 2;
				// Always from the end the tip comes from.
				list.push(u <= v ? [v, u, key, a, b, c] : [u, v, key, c, b, a]);
			}
		list.sort((p, q) => p[0] - q[0]);
		this.to = Float32Array.from(list, (p) => p[0]);
		this.from = Float32Array.from(list, (p) => p[1]);
		this.key = Uint16Array.from(list, (p) => p[2]);
		this.piece = Uint32Array.from(list.flatMap((p) => p.slice(3)));

		const beads: [number, number][] = [];
		for (const [ink, at] of dotPieces(f, (j) => terminals || f.term[j] < 0))
			for (const j of at) beads.push([j, ink]);
		beads.sort((p, q) => dots[p[0]] - dots[q[0]]);
		this.dot = Uint32Array.from(beads, (p) => p[0]);
		this.ink = Uint8Array.from(beads, (p) => p[1]);
	}

	/** Opens the mask over everything that has finished growing by `ms`; true once that is all. */
	step(ms: number) {
		const { mask, f, xy, dotXY, piece, dot } = this;
		const { k } = this.view;
		const widths = new Map<number, number[]>();
		for (; this.grown < this.to.length && this.to[this.grown] + SWELL <= ms; this.grown++) {
			const lw = this.key[this.grown] & 1023;
			const list = widths.get(lw);
			if (list) list.push(this.grown);
			else widths.set(lw, [this.grown]);
		}
		for (const [lw, list] of widths) {
			mask.lineWidth = lw / 8 + 2; // a px either side, clear of the line's soft edge
			mask.beginPath();
			for (const n of list) {
				const a = 2 * piece[3 * n],
					b = 2 * piece[3 * n + 1],
					c = 2 * piece[3 * n + 2];
				mask.moveTo((xy[a] + xy[b]) / 2, (xy[a + 1] + xy[b + 1]) / 2);
				mask.quadraticCurveTo(xy[b], xy[b + 1], (xy[b] + xy[c]) / 2, (xy[b + 1] + xy[c + 1]) / 2);
			}
			mask.stroke();
		}
		mask.beginPath();
		for (; this.filled < dot.length; this.filled++) {
			const j = dot[this.filled];
			if (this.births.dots[j] + this.budMs(j) > ms) break;
			const r = f.dots[j * 7 + 2] * k + 1;
			mask.moveTo(dotXY[2 * j] + r, dotXY[2 * j + 1]);
			mask.arc(dotXY[2 * j], dotXY[2 * j + 1], r, 0, Math.PI * 2);
		}
		mask.fill();
		return this.grown === this.to.length && this.filled === dot.length;
	}

	/** Draws `plate` (this view's size, device px) on `ctx`, only where it has finished growing. */
	show(ctx: Ctx, plate: CanvasImageSource) {
		put(ctx, plate);
		ctx.save();
		ctx.resetTransform();
		ctx.globalCompositeOperation = 'destination-in';
		ctx.drawImage(this.mask.canvas, 0, 0);
		ctx.restore();
	}

	/** Draws what is still growing at `ms`. */
	tips(ctx: Ctx, colors: string[], ms: number) {
		const { f, xy, dotXY, piece, dot, births } = this;
		const { k } = this.view;
		// How far (0..1) something born at `t` still is from settling, and where that puts it.
		const loose = (t: number) => (1 - clamp((ms - t) / SWELL)) ** 2 * WANDER * k;
		const sideX = (y: number) => Math.sin(y / (24 * k) + ms / 170),
			sideY = (x: number) => Math.sin(x / (29 * k) - ms / 210);
		const p = [0, 0, 0, 0, 0, 0];
		const lines = new Map<number, number[]>();
		for (let n = this.grown; n < this.to.length && this.to[n] <= ms + SPAN; n++) {
			if (this.from[n] >= ms) continue;
			for (let e = 0; e < 3; e++) {
				const i = piece[3 * n + e],
					x = xy[2 * i],
					y = xy[2 * i + 1],
					q = loose(births.pts[i]);
				p[2 * e] = x + q * sideX(y);
				p[2 * e + 1] = y + q * sideY(x);
			}
			const x0 = (p[0] + p[2]) / 2,
				y0 = (p[1] + p[3]) / 2;
			// The piece the tip is on is drawn only as far as the tip (de Casteljau).
			const u = clamp((ms - this.from[n]) / (this.to[n] - this.from[n] || 1));
			const x1 = x0 + (p[2] - x0) * u,
				y1 = y0 + (p[3] - y0) * u;
			const x2 = p[2] + ((p[4] - p[2]) / 2) * u,
				y2 = p[3] + ((p[5] - p[3]) / 2) * u;
			const width = 0.22 + 0.78 * easeOut(clamp((ms - this.to[n]) / SWELL));
			const key =
				(this.key[n] >> 10) * 1024 + Math.max(2, Math.round((this.key[n] & 1023) * width));
			const list = lines.get(key);
			const seg = [x0, y0, x1, y1, x1 + (x2 - x1) * u, y1 + (y2 - y1) * u];
			if (list) list.push(...seg);
			else lines.set(key, seg);
		}
		ctx.globalCompositeOperation = 'darken';
		ctx.lineCap = 'round';
		for (const [key, l] of lines) {
			ctx.strokeStyle = colors[key >> 10];
			ctx.lineWidth = (key & 1023) / 8;
			ctx.beginPath();
			for (let n = 0; n < l.length; n += 6) {
				ctx.moveTo(l[n], l[n + 1]);
				ctx.quadraticCurveTo(l[n + 2], l[n + 3], l[n + 4], l[n + 5]);
			}
			ctx.stroke();
		}
		const beads = new Map<number, number[]>();
		for (let n = this.filled; n < dot.length && births.dots[dot[n]] < ms; n++) {
			const j = dot[n],
				t = births.dots[j],
				u = clamp((ms - t) / this.budMs(j));
			const x = dotXY[2 * j],
				y = dotXY[2 * j + 1],
				q = f.term[j] < 0 ? loose(t) : 0;
			const bead = [x + q * sideX(y), y + q * sideY(x), f.dots[j * 7 + 2] * k * easeOut(u)];
			const list = beads.get(this.ink[n]);
			if (list) list.push(...bead);
			else beads.set(this.ink[n], bead);
		}
		ctx.globalCompositeOperation = 'source-over';
		for (const [ink, l] of beads) {
			ctx.fillStyle = colors[ink];
			ctx.beginPath();
			for (let n = 0; n < l.length; n += 3) {
				ctx.moveTo(l[n] + l[n + 2], l[n + 1]);
				ctx.arc(l[n], l[n + 1], l[n + 2], 0, Math.PI * 2);
			}
			ctx.fill();
		}
	}

	private budMs(j: number) {
		return this.f.term[j] < 0 ? BUD : BLOOM;
	}
}

type Drawn = { xy: Float32Array; dotXY: Float32Array };

/**
 * Cuts essay `e`'s branch out of the drawing on `ctx`, whose fibres lie at `at`, and returns
 * it as it was drawn, with its swaying fibres where they are `now`.
 */
export function cutBranch(
	f: Flat & { fibres: Fibres },
	e: number,
	{ colors, boost, dpr, k }: { colors: string[]; boost: number[]; dpr: number; k: number },
	ctx: CanvasRenderingContext2D,
	at: Drawn,
	now: Drawn
): Branch {
	const box = ctx.canvas.getBoundingClientRect();
	const view = { w: box.width, h: box.height, dpr, k };
	const others = new Growth(f, view, boost, at.xy, at.dotXY, withoutBranch(f, e), true);
	others.step(0);
	others.show(ctx, ctx.canvas);
	return {
		f,
		fibres: f.fibres,
		essay: e,
		k,
		colors,
		pieces: pieces(f, k, boost, (i) => f.b[i] === e),
		dots: dotPieces(f, (j) => f.dots[j * 7 + 6] === e),
		xy: now.xy,
		dotXY: now.dotXY,
		x: box.left,
		y: box.top
	};
}

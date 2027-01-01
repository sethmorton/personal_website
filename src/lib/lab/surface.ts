// The canvases the cell is drawn on. The decoded plate and its canvases are made on the first
// visit to the homepage and kept while the site is open, so coming back from an essay finds
// them ready. Without WebGL 2, or while the browser has taken it away, a canvas shows a still
// drawing of the whole cell instead.

import { clearPaper, dotPieces, fillDots, inkColors, pieces, strokePieces } from './ink';
import {
	GROWN,
	inkBatch,
	inkPoints,
	inkRenderer,
	type Births,
	type Ink,
	type InkPoints,
	type InkRenderer,
	type Laid,
	type Moment,
	type Sheet
} from './inkGl';
import { isNight } from './daylight';
import type { Fit } from './fit';
import type { RealPlate } from './inkPlate';
import type { PlateFailed, PlateMeta, PlateRequest, PlateWarped } from './plate.worker';
// Content-hashed asset URL, so the ~320 KB trace is cached immutably.
import traceUrl from './trace.json?url';

/** The decoded trace: what never changes with the layout. */
export type Plate = {
	meta: PlateMeta;
	points: InkPoints;
	/** Lays every point out on a page, off the main thread. */
	warp(fit: Fit): Promise<PlateWarped>;
};

let plate: Promise<Plate> | undefined;
/** The plate, fetched on first use; rejects if it cannot be had (the next call tries again). */
export const thePlate = () => (plate ??= loadPlate());

function loadPlate() {
	const worker = new Worker(new URL('./plate.worker.ts', import.meta.url), { type: 'module' });
	const post = (m: PlateRequest) => worker.postMessage(m);
	const asked = new Map<number, (m: PlateWarped) => void>();
	let ids = 0;
	post({ type: 'load', url: traceUrl });
	return new Promise<Plate>((resolve, reject) => {
		const fail = () => {
			worker.terminate();
			plate = undefined;
			reject(new Error('No ink plate'));
		};
		worker.addEventListener('error', fail);
		worker.addEventListener('message', ({ data }) => {
			const m: PlateMeta | PlateWarped | PlateFailed = data;
			if (m.type === 'failed') return fail();
			if (m.type === 'warped') {
				asked.get(m.id)?.(m);
				return void asked.delete(m.id);
			}
			const warp = ({ k, warp }: Fit) => {
				post({ type: 'warp', id: ++ids, k, warp });
				return new Promise<PlateWarped>((r) => asked.set(ids, r));
			};
			resolve({ meta: m, points: inkPoints(m), warp });
		});
	});
}

/** A css colour as computed, 0..1 each. */
export const rgb = (css: string) => {
	const scale = css.startsWith('color(') ? 1 : 255;
	return (css.match(/[\d.]+(e-?\d+)?/g) ?? []).slice(0, 3).map((v) => Number(v) / scale);
};

/** The tree's inks after dark, from the paper up: moonlit where the cell is darkest by day. */
const NIGHT = ['#0c1a2c', '#1f4b66', '#4b93b5', '#a5d0dc', '#f4f8f1'];
const GOLD = [0.94, 0.72, 0.33];
const LEAF = [0.84, 0.6, 0.18]; // ...and by day: --gold's hue, as bright as leaf on paper
const nightInks = (steps: number) =>
	Array.from({ length: steps }, (_, i) => {
		const f = (i / (steps - 1)) * (NIGHT.length - 1),
			n = Math.min(f | 0, NIGHT.length - 2);
		const hex = (j: number) => [1, 3, 5].map((c) => parseInt(NIGHT[j].slice(c, c + 2), 16));
		const to = hex(n + 1);
		return hex(n).map((v, c) => v + (to[c] - v) * (f - n));
	});
/** The page's colours as they are now: the canvases are opaque, so they must be on its paper. */
function inksNow(pal: number[][]) {
	const css = getComputedStyle(document.body),
		night = isNight();
	return {
		night,
		gold: night ? GOLD : LEAF,
		pal: night ? nightInks(pal.length) : pal,
		paper: rgb(css.backgroundColor)
	};
}

/** Everything as it is when nothing moves. */
export const STILL: Moment = {
	age: GROWN,
	current: { gain: 0, t: 0, x: 0, y: 0, stir: 0 },
	waves: [],
	now: 0,
	gone: -1,
	full: 1
};

/** Whether point (or, after the points, dot) `i` shows: the tree is pruned. */
export const drawn = ({ pruned }: PlateMeta, i: number) => !pruned[i] || !isNight();

export class Surface {
	readonly canvas = document.createElement('canvas');
	readonly sheet: Sheet = {
		...{ w: 1, h: 1, dpr: 1, k: 1, x: 0, y: 0, feather: 0 },
		...{
			dots: true,
			boost: [1, 1, 1, 1, 1, 1],
			paper: [1, 1, 1],
			night: false,
			gold: GOLD,
			pal: new Array<number[]>(17).fill([0, 0, 0])
		}
	};
	laid: Laid | undefined;
	private renderer: InkRenderer | undefined;
	private lost = false;
	private still: HTMLCanvasElement | undefined;
	private host: HTMLElement | undefined;
	private plate: Plate | undefined;
	private realPlate: RealPlate | undefined;
	private moment = STILL;
	private boxes: number[][] = [];
	private stale = true; // the still drawing is of another layout
	private layout = '';
	private asked = '';

	/** `clear`: over the page rather than on its paper. */
	constructor(clear: boolean) {
		this.canvas.setAttribute('aria-hidden', 'true');
		this.renderer = inkRenderer(this.canvas, clear);
		for (const type of ['webglcontextlost', 'webglcontextrestored'])
			this.canvas.addEventListener(type, () => {
				this.lost = type === 'webglcontextlost';
				this.stale = true;
				this.put();
				this.draw(this.moment);
			});
	}
	/** Whether it can move. */
	get alive() {
		return !!this.renderer && !this.lost;
	}

	/** Puts the canvas into `host`. */
	put(host = this.host) {
		this.host = host;
		if (this.alive) host?.replaceChildren(this.canvas);
		else {
			this.still ??= document.createElement('canvas');
			this.still.setAttribute('aria-hidden', 'true');
			host?.replaceChildren(this.still);
		}
	}

	/**
	 * Lays the plate out by `fit`, keeping clear of `boxes`; `births(xy)` says when it grows, if
	 * it does. False if it has been asked for another layout meanwhile.
	 */
	async lay(
		plate: Plate,
		fit: Fit,
		boxes: number[][],
		sway: boolean,
		births?: (xy: Float32Array, dotXY: Float32Array) => Births | undefined
	) {
		this.plate = plate;
		this.boxes = boxes;
		const layout = (this.asked = JSON.stringify(fit));
		if (layout !== this.layout || !this.laid) {
			const { xy, dotXY } = await plate.warp(fit);
			if (this.asked !== layout) return false;
			this.layout = layout;
			this.laid = { xy, dotXY };
		}
		const { meta, points } = plate;
		const { xy, dotXY } = this.laid;
		const swaying = sway ? { sway: meta.sway, dotSway: meta.dotSway } : {};
		this.laid = { xy, dotXY, ...swaying, births: births?.(xy, dotXY) };
		const { w, h, k } = fit;
		Object.assign(this.sheet, { w, h, k, ...inksNow(meta.pal), dpr: devicePixelRatio || 1 });
		this.stale = true;
		const at = points.at.filter((i) => drawn(meta, i)),
			beads = points.beads.filter((j) => drawn(meta, meta.w.length + j));
		const ink = inkBatch(at.length, beads.length);
		this.renderer?.ink('plate', points.fill(ink, at, beads, this.laid));
		this.renderer?.halo(boxes);
		return true;
	}

	ink(name: 'line' | 'plate' | 'spines', ink: Ink) {
		this.renderer?.ink(name, ink);
	}

	realPlateTextures(ink: HTMLImageElement, meta: HTMLImageElement) {
		this.renderer?.realPlateTextures(ink, meta);
	}

	realPlateMesh(build?: () => RealPlate) {
		if (!this.renderer) return;
		const plate = (this.realPlate = build?.());
		this.sheet.realPlate = plate;
		this.renderer.realPlateMesh(plate?.mesh ?? null, plate?.dMax ?? 0);
		if (plate) this.renderer.ink('approach', plate.approaches);
	}

	get activeRealPlate() {
		return this.alive && this.renderer!.hasRealPlate ? this.realPlate : undefined;
	}

	draw(moment: Moment) {
		this.moment = moment;
		if (this.alive) this.renderer!.draw(this.sheet, moment);
		else if (this.stale && this.still && this.plate && this.laid) {
			this.stale = false;
			this.drawStill(this.still, this.plate.meta);
		}
	}

	private drawStill(canvas: HTMLCanvasElement, f: PlateMeta) {
		const { w, h, dpr, k, feather, dots, boost, pal, night } = this.sheet;
		canvas.width = Math.round(w * dpr);
		canvas.height = Math.round(h * dpr);
		const g = canvas.getContext('2d')!,
			colors = inkColors(pal);
		g.scale(dpr, dpr);
		g.globalCompositeOperation = night ? 'lighten' : 'darken';
		strokePieces(
			g,
			colors,
			pieces(f, k, boost, (i) => drawn(f, i)),
			this.laid!.xy
		);
		const shown = dotPieces(f, (j) => (dots || f.term[j] < 0) && drawn(f, f.w.length + j));
		fillDots(g, colors, shown, f.dots, this.laid!.dotXY, k);
		clearPaper(g, w, h, this.boxes, feather);
	}
}

const surfaces = new Map<string, Surface>();
/** The canvas called `name`, made on first use. */
export function theSurface(name: 'figure' | 'strip' | 'nerve') {
	let s = surfaces.get(name);
	if (!s) surfaces.set(name, (s = new Surface(name === 'nerve')));
	return s;
}

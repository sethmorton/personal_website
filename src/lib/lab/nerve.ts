// An essay's branch of the homepage cell and the nerve in that essay's margin (BlogToc.svelte)
// are one fibre. Following the essay, its branch lets go of the cell, draws its twigs and
// stipple into a single line and straightens into the margin, where the sections bud off it;
// coming back, the line bends home and the cell takes it in again. The fibre is drawn on a
// canvas above both pages while it is between them, and is hidden on each page meanwhile.

import { tick } from 'svelte';
import { selectedWriting } from '$lib/data/writing';
import type { Flat, Pieces } from './ink';
import type { Fibres } from './fibres';

/** One essay's branch as the homepage draws it, in window px. */
export type Branch = {
	f: Flat;
	fibres: Fibres;
	essay: number;
	/** Css px per plate px. */
	k: number;
	colors: string[];
	pieces: Pieces;
	dots: Pieces;
	xy: Float32Array;
	dotXY: Float32Array;
	/** Window position of the drawing's own origin. */
	x: number;
	y: number;
};
/** The homepage cell (inkNeurons.ts), while it is mounted. */
export type Cell = {
	/** Stops drawing essay `e`'s branch and hands it over. */
	release(e: number): Branch | undefined;
	/** Draws the whole cell again. */
	rejoin(): void;
};
let cell: Cell | undefined;
/** Set while a fibre is on its way back to a cell that is not drawn yet. */
let onCell: (() => void) | undefined;

const MS = 720;
const LAG = 0.45; // how much later the essay's end of the line moves than the cell's end
const SAMPLES = 72;
const LEAVING = [0.6, 1];
const RETURNING = [0.2, 0.7]; // it stays pale while it crosses the bio

let stop: (() => void) | undefined; // drops the fibre wherever it is

/** The homepage announces its cell just before first drawing it; the result withdraws it. */
export function cellReady(c: Cell) {
	cell = c;
	onCell?.();
	onCell = undefined;
	return () => {
		if (cell === c) cell = undefined;
	};
}

const clamp = (v: number) => Math.min(Math.max(v, 0), 1);
const smooth = (a: number, b: number, v: number) => {
	const u = clamp((v - a) / (b - a));
	return u * u * (3 - 2 * u);
};

/** The margin nerve: its line from the bottom up (the cell's end first), and its two inks. */
function readMargin() {
	const line = document.querySelector<SVGPathElement>('.blog-toc .trunk');
	const inked = document.querySelector<SVGPathElement>('.blog-toc .ink .trunk');
	if (!line || !inked) return;
	const box = line.ownerSVGElement!.getBoundingClientRect();
	const total = line.getTotalLength();
	const at = Array.from({ length: SAMPLES + 1 }, (_, n) => {
		const p = line.getPointAtLength(total * (1 - n / SAMPLES));
		return [box.left + p.x, box.top + p.y];
	});
	const read = Number(line.closest<HTMLElement>('.blog-toc')!.dataset.read);
	return {
		at,
		pale: getComputedStyle(line).stroke,
		ink: getComputedStyle(inked).stroke,
		width: parseFloat(getComputedStyle(line).strokeWidth),
		/** The part of the line, from its top, that reading has inked. */
		unread: 1 - clamp(read / total)
	};
}
type Margin = NonNullable<ReturnType<typeof readMargin>>;

/** The branch's own line, smoothed through its stipple: SAMPLES + 1 window px points. */
function homeLine({ f, fibres, essay, xy, dotXY, x, y }: Branch) {
	const path = fibres.paths[essay],
		points = f.w.length;
	const raw = Array.from(path, (i) =>
		i < points ? [xy[2 * i], xy[2 * i + 1]] : [dotXY[2 * (i - points)], dotXY[2 * (i - points) + 1]]
	);
	const foot = Array.from(path, (i) => fibres.foot[i]);
	const last = raw.length - 1;
	return Array.from({ length: SAMPLES + 1 }, (_, n) => {
		const s = n / SAMPLES,
			reach = Math.min(0.045, s, 1 - s); // the ends stay put
		let sx = 0,
			sy = 0,
			sum = 0;
		for (let i = 0; i <= last; i++) {
			const v = 1 - Math.abs(foot[i] - s) / (reach + 0.012);
			if (v > 0) (sx += v * raw[i][0]), (sy += v * raw[i][1]), (sum += v);
		}
		if (!sum) {
			const i = Math.max(
				1,
				foot.findIndex((v) => v >= s)
			);
			const u = (s - foot[i - 1]) / (foot[i] - foot[i - 1] || 1);
			return [0, 1].map((c) => raw[i - 1][c] + (raw[i][c] - raw[i - 1][c]) * u + (c ? y : x));
		}
		return [sx / sum + x, sy / sum + y];
	});
}

/**
 * Draws the fibre at `p`: 0 is the branch exactly as the homepage draws it, 1 the margin's,
 * whose paler ink it has between the `pale` pair of `p`.
 */
function draw(
	ctx: CanvasRenderingContext2D,
	b: Branch,
	home: number[][],
	m: Margin,
	p: number,
	pale = LEAVING
) {
	const { f, fibres, xy, dotXY, colors } = b;
	// The cell's end leads and the essay's end trails, so the line bends rather than turns.
	const gone = (s: number) => {
		const u = clamp(p * (1 + LAG) - LAG * s);
		return u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2;
	};
	const place = (i: number, x: number, y: number) => {
		const s = fibres.foot[i],
			e = gone(s),
			n = Math.min(s * SAMPLES, SAMPLES - 1e-6),
			j = n | 0;
		const to = (c: number) => m.at[j][c] + (m.at[j + 1][c] - m.at[j][c]) * (n - j);
		return [x + (to(0) - x) * e, y + (to(1) - y) * e];
	};
	const line = home.map(([x, y], n) => {
		const e = gone(n / SAMPLES);
		return [x + (m.at[n][0] - x) * e, y + (m.at[n][1] - y) * e];
	});
	ctx.clearRect(0, 0, innerWidth, innerHeight);
	ctx.lineCap = ctx.lineJoin = 'round';
	const stroke = (from: number, to: number, color: string) => {
		ctx.strokeStyle = color;
		ctx.beginPath();
		for (let n = from; n <= to; n++) ctx.lineTo(line[n][0], line[n][1]);
		ctx.stroke();
	};
	ctx.lineWidth = m.width * smooth(0, 0.35, p);
	const tint = smooth(pale[0], pale[1], p),
		turn = Math.round(m.unread * SAMPLES);
	if (p > 0 && tint < 1) stroke(0, SAMPLES, colors[colors.length - 1]);
	ctx.globalAlpha = tint;
	if (tint > 0) stroke(0, SAMPLES, m.pale);
	if (tint > 0 && turn < SAMPLES) stroke(turn, SAMPLES, m.ink);
	ctx.globalAlpha = 1;

	const left = 1 - smooth(0.04, 0.6, p); // of the twigs, the swellings and the stipple
	if (left <= 0) return;
	ctx.globalCompositeOperation = 'darken';
	for (const [key, list] of b.pieces) {
		ctx.strokeStyle = colors[key >> 10];
		ctx.lineWidth = ((key & 1023) / 8) * left;
		ctx.beginPath();
		for (let n = 0; n < list.length; n += 3) {
			// Where a twig from one side meets one from another they part, or they would stretch.
			if (Math.abs(fibres.foot[list[n]] - fibres.foot[list[n + 2]]) > 0.1) continue;
			const [q0, q1, q2] = [list[n], list[n + 1], list[n + 2]].map((i) =>
				place(i, xy[2 * i] + b.x, xy[2 * i + 1] + b.y)
			);
			ctx.moveTo((q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2);
			ctx.quadraticCurveTo(q1[0], q1[1], (q1[0] + q2[0]) / 2, (q1[1] + q2[1]) / 2);
		}
		ctx.stroke();
	}
	ctx.globalCompositeOperation = 'source-over';
	for (const [key, list] of b.dots) {
		ctx.fillStyle = colors[key];
		ctx.beginPath();
		for (const j of list) {
			const [x, y] = place(j + f.w.length, dotXY[2 * j] + b.x, dotXY[2 * j + 1] + b.y),
				r = f.dots[j * 7 + 2] * b.k * left;
			ctx.moveTo(x + r, y);
			ctx.arc(x, y, r, 0, Math.PI * 2);
		}
		ctx.fill();
	}
}

/** A canvas over the whole window; the page underneath hides its own copy of the fibre. */
function lift() {
	const canvas = document.createElement('canvas'),
		dpr = devicePixelRatio || 1;
	canvas.className = 'nerve';
	canvas.setAttribute('aria-hidden', 'true');
	canvas.width = Math.round(innerWidth * dpr);
	canvas.height = Math.round(innerHeight * dpr);
	const ctx = canvas.getContext('2d')!;
	ctx.scale(dpr, dpr);
	document.body.append(canvas);
	document.documentElement.dataset.nerve = '';
	let raf = 0;
	const off = new AbortController();
	const drop = () => {
		off.abort();
		stop = undefined;
		onCell = undefined;
		cancelAnimationFrame(raf);
		canvas.remove();
		delete document.documentElement.dataset.nerve;
		cell?.rejoin();
	};
	// The page moves under it if the reader scrolls, so it is there at once.
	for (const type of ['wheel', 'touchmove'])
		addEventListener(type, drop, { passive: true, signal: off.signal });
	/** Moves the fibre from one page's place for it to the other's, then lets that page have it. */
	const fly = (b: Branch, m: Margin, out: boolean) => {
		const home = homeLine(b);
		let t0 = 0;
		const step = (now: number) => {
			t0 ||= now;
			const u = (now - t0) / MS;
			if (u >= 1) return drop();
			// Sections may start to bud where the line already lies.
			if (out && u > 0.72) document.documentElement.dataset.nerve = 'near';
			draw(ctx, b, home, m, out ? u : 1 - u, out ? LEAVING : RETURNING);
			raf = requestAnimationFrame(step);
		};
		draw(ctx, b, home, m, out ? 0 : 1);
		raf = requestAnimationFrame(step);
	};
	return { ctx, drop, fly };
}

/**
 * Called as a page change starts. If it is between the homepage and one of its essays, takes
 * the fibre off the page being left; the returned `arrive` sends it on once the next page is
 * in place, and `drop` abandons it if that page never comes.
 */
export function carry(from?: string, to?: string) {
	stop?.();
	if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	const essay = (path?: string) => selectedWriting.findIndex((w) => w.href === path);
	if (from === '/' && to !== '/') {
		const branch = essay(to) < 0 ? undefined : cell?.release(essay(to));
		if (!branch) return;
		const { ctx, drop, fly } = lift();
		stop = drop;
		// Until there is a margin to go to, any will do: at p = 0 none of it shows.
		const at = Array.from({ length: SAMPLES + 1 }, () => [0, 0]);
		draw(ctx, branch, at, { at, pale: '', ink: '', width: 0, unread: 1 }, 0);
		const arrive = async () => {
			await tick();
			if (stop !== drop) return;
			const margin = readMargin();
			if (margin) fly(branch, margin, true);
			else drop();
		};
		return { arrive, drop };
	}
	if (to === '/' && essay(from) >= 0) {
		const margin = readMargin();
		if (!margin) return;
		const { ctx, drop, fly } = lift();
		stop = drop;
		ctx.lineCap = ctx.lineJoin = 'round';
		ctx.lineWidth = margin.width;
		const turn = Math.round(margin.unread * SAMPLES);
		for (const [first, color] of [
			[0, margin.pale],
			[turn, margin.ink]
		] as const) {
			ctx.strokeStyle = color;
			ctx.beginPath();
			if (first < SAMPLES) for (const [x, y] of margin.at.slice(first)) ctx.lineTo(x, y);
			ctx.stroke();
		}
		const taken = new Promise<void>((resolve) => {
			onCell = () => {
				const branch = cell!.release(essay(from));
				if (branch) fly(branch, margin, false);
				else drop();
				resolve();
			};
		});
		// The homepage waits a moment for its cell, so the line always has somewhere to go.
		const arrive = async () => {
			const late = new Promise((r) => setTimeout(r, 450));
			await Promise.race([taken, late]);
			if (onCell && stop === drop) drop();
		};
		return { arrive, drop };
	}
}

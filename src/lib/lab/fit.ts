// Where the ink plate goes on the homepage: measures the live layout (reads only) and says how
// to bend the plate so the soma and the five axon dots land on it.
// At night the same plate is stood upright, a tree in the gap between the columns.

import { isNight } from './daylight';
import { SOMA } from './ink';
import type { PlateMeta, PlateWarp } from './plate.worker';

type Pt = [number, number];
// The phone masthead fits the name into the upper left of this plate window.
export const PHONE_CROP = { x0: 0, x1: 0.64, y0: 0.12, y1: 0.86 };

export type Fit = { w: number; h: number; k: number; warp: PlateWarp };

/** Each essay's dot, level with its title's first line and 20px to its left. */
export const dotsBeside = (essays: HTMLElement[], origin: DOMRect) =>
	essays.map((el): Pt => {
		const title = el.querySelector<HTMLElement>('[data-title]')!;
		const r = title.getBoundingClientRect();
		const line = parseFloat(getComputedStyle(title).lineHeight);
		return [r.left - origin.left - 20, r.top + line / 2 - origin.top];
	});

/** Phones: a plain crop of the plate, fitted to its canvas. */
function fitFigure({ W, H }: PlateMeta, canvas: HTMLElement): Fit {
	const w = canvas.clientWidth,
		h = canvas.clientHeight;
	const cw = (PHONE_CROP.x1 - PHONE_CROP.x0) * W,
		ch = (PHONE_CROP.y1 - PHONE_CROP.y0) * H;
	const k = Math.min(w / cw, h / ch);
	const warp = {
		x0: PHONE_CROP.x0 * W - (w / k - cw) / 2,
		y0: PHONE_CROP.y0 * H - (h / k - ch) / 2
	};
	return { w, h, k, warp };
}

/** Phones: the branches alone, in the strip beside the list, `k` css px per plate px. */
export function fitStrip(
	{ plateDots }: PlateMeta,
	strip: HTMLElement,
	essays: HTMLElement[],
	k: number
): Fit {
	const box = strip.getBoundingClientRect();
	const dots = dotsBeside(essays, box);
	const warp = {
		src: [...plateDots, ...plateDots.map(([x, y]) => [x - 210, y])],
		dst: [...dots, ...dots.map(([, y]) => [0, y])],
		cells: []
	};
	return { w: box.width, h: box.height, k, warp };
}

/** Wide screens: the whole plate behind the page, its soma low on the left and its dots on the essays. */
function fitPage({ H, plateDots }: PlateMeta, home: HTMLElement, essays: HTMLElement[]): Fit {
	const w = home.clientWidth,
		h = home.clientHeight;
	const box = home.getBoundingClientRect();
	const intro = home.querySelector('[data-intro]')!.getBoundingClientRect();
	const dots = dotsBeside(essays, box);
	const x = dots[0][0] * 0.45;
	// Match the daytime real-ink soma, with its roots in the grass.
	const y = Math.min(h * 0.85, Math.max(h * 0.8, intro.bottom - box.top + 0.165 * h));
	// The cell keeps its own proportions: it is turned and sized so that the middle of its dots
	// lands on the middle of the essays'. Sizing it by the width alone draws it too small.
	const reach = (ends: number[][], [sx, sy]: Pt) => {
		const mean = (i: number) => ends.reduce((sum, e) => sum + e[i], 0) / ends.length;
		return [mean(0) - sx, mean(1) - sy];
	};
	const [px, py] = reach(plateDots, SOMA),
		[qx, qy] = reach(dots, [x, y]);
	const long = px * px + py * py;
	const c = (px * qx + py * qy) / long,
		s = (px * qy - py * qx) / long;
	const k = Math.hypot(c, s);
	// The two twigs on the crown's near side would reach into the bio: they lean out past it.
	const clear = intro.right - box.left + (36 * h) / H;
	const twigs = TWIGS.map(([tx, ty]): Pt => {
		const dx = tx - SOMA[0],
			dy = ty - SOMA[1];
		return [Math.max(clear, x + c * dx - s * dy), y + s * dx + c * dy];
	});
	const warp = {
		src: [SOMA, ...plateDots, ...TWIGS],
		dst: [[x, y], ...dots, ...twigs],
		cells: [[...SOMA, 90, Math.atan2(s, c)]]
	};
	return { w, h, k, warp };
}
/** The ends of the crown's two twigs nearest the bio, plate px. */
const TWIGS = [
	[609, 395],
	[588, 495]
];

/**
 * The tree: places on the plate, and where each goes. Across, 0..1 is the gap the crown has;
 * up, 0..1 is from the soma to the first essay's dot, and down to -1 the foot of the page.
 */
const TREE = [
	[600, 586, 0.43, 0.234], // above the first fork
	[600, 678, 0.608, 0.148], // room for the two lowest limbs to leave the trunk
	[610, 400, 0.03, 0.47], // the crown's outer twigs, from the lowest round to the top
	[720, 310, 0.09, 0.74],
	[800, 235, 0.19, 0.96],
	[842, 263, 0.53, 0.92],
	[760, 441, 0.39, 0.6],
	[830, 500, 0.7, 0.55],
	[713, 665, 0.76, 0.204],
	[740, 695, 0.83, 0.18],
	[750, 714, 0.84, 0.166],
	[870, 662, 0.84, 0.275],
	[909, 671, 0.9, 0.305],
	[440, 812, 0.75, -1.9], // the root furthest right
	[95, 520, -0.6, -1.5], // the roots, from left to right
	[0, 640, -0.3, -2],
	[60, 800, 0.2, -2.4],
	[180, 970, 0.7, -2.1]
];
const TWIG = 3; // the place in TREE a seed comes off
const TURN = (-68 * Math.PI) / 180; // the cell body leans over by this much to stand

/** The plate stood upright on `soma`, its crown between `left` and `right`, px from the origin. */
function treeWarp(soma: Pt, dots: Pt[], left: number, right: number, h: number, meta: PlateMeta) {
	const top = soma[1] - dots[0][1],
		deep = h - soma[1];
	return {
		src: [SOMA, ...meta.plateDots, ...TREE.map(([x, y]) => [x, y])],
		dst: [
			soma,
			...dots,
			...TREE.map(([, , u, v]) => [left + (right - left) * u, soma[1] - v * (v > 0 ? top : deep)])
		],
		cells: [[...SOMA, 60, TURN]]
	};
}

/** Where a drawing has its soma, px on it: a seed goes in there, and by day comes out again. */
export const somaOf = ({ k, warp }: Fit) =>
	('dst' in warp ? warp.dst[0] : [(SOMA[0] - warp.x0) * k, (SOMA[1] - warp.y0) * k]) as Pt;

/** The twig of a tree's crown a seed comes off. */
export const twigOf = (tree: Fit) =>
	'dst' in tree.warp ? (tree.warp.dst.at(TWIG - TREE.length) as Pt) : somaOf(tree);

/** The middle of the place the seed falls to (+page.svelte), where the tree has its soma. */
function seedAt(home: HTMLElement, origin: DOMRect): Pt {
	const r = home.querySelector('[data-seed]')!.getBoundingClientRect();
	return [r.left + r.width / 2 - origin.left, r.top + r.height / 2 - origin.top];
}

/** Night, wide screens: the tree grows between the columns. */
function fitTree(meta: PlateMeta, home: HTMLElement, essays: HTMLElement[]): Fit {
	const box = home.getBoundingClientRect();
	const intro = home.querySelector('[data-intro]')!.getBoundingClientRect();
	const dots = dotsBeside(essays, box);
	const h = home.clientHeight;
	const left = intro.right - box.left + 24;
	const warp = treeWarp(seedAt(home, box), dots, left, dots[0][0], h, meta);
	return { w: home.clientWidth, h, k: h / meta.H, warp };
}

/** Night, phones: the tree stands in the masthead beside the name. */
function fitSapling(meta: PlateMeta, home: HTMLElement, canvas: HTMLElement): Fit {
	const w = canvas.clientWidth,
		h = canvas.clientHeight;
	const dots = SAPLING.map(([x, y]): Pt => [x * w, y * h]);
	const soma = seedAt(home, canvas.getBoundingClientRect());
	const warp = treeWarp(soma, dots, 0.55 * w, 0.95 * w, h, meta);
	return { w, h, k: (0.9 * h) / meta.H, warp };
}
/** Where the sapling's five limbs end, as parts of the masthead. */
const SAPLING = [
	[0.84, 0.04],
	[0.92, 0.18],
	[0.96, 0.33],
	[0.96, 0.49],
	[0.95, 0.64]
];

/** The drawing for this light and this screen. */
export function fitDrawing(
	meta: PlateMeta,
	home: HTMLElement,
	figure: HTMLElement,
	essays: HTMLElement[],
	phone: boolean
): Fit {
	const night = isNight();
	if (phone) return night ? fitSapling(meta, home, figure) : fitFigure(meta, figure);
	return (night ? fitTree : fitPage)(meta, home, essays);
}

/** Every line of `[data-text]` in `home` that reaches into `canvas`, [x, y, w, h] on it. */
export function textBoxes(home: HTMLElement, canvas: HTMLElement) {
	const origin = canvas.getBoundingClientRect(),
		boxes: number[][] = [];
	for (const el of home.querySelectorAll('[data-text]')) {
		// An essay's dot is beside its words, and their halo must not cut it.
		const pad = el.closest('[data-essay]') ? 10 : 0;
		const range = document.createRange();
		range.selectNodeContents(el);
		for (const r of range.getClientRects())
			if (r.width > pad && r.top < origin.bottom)
				boxes.push([r.left - origin.left + pad, r.top - origin.top, r.width - pad, r.height]);
	}
	return boxes;
}

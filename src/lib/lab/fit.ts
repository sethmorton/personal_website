// Where the ink plate goes on the homepage: measures the live layout (reads only) and says how
// to bend the plate so the soma, the five axon dots and the drawing's empty zones land on it.
// At night the same plate is stood upright, a tree in the gap between the columns.

import { isNight } from './daylight';
import { SOMA } from './ink';
import type { PlateMeta, PlateWarp } from './plate.worker';

type Pt = [number, number];
// Plate frame anchors (fractions), every 1/8 along each edge, pinned to the viewport frame:
// fewer let the plate's edge bow inward between anchors and leave a bare strip.
const FRAME = Array.from({ length: 8 }, (_, i) => i / 8).flatMap((f) => [
	[f, 0],
	[1, f],
	[1 - f, 1],
	[0, 1 - f]
]);
// The phone masthead fits the name into the upper left of this plate window.
const PHONE_CROP = { x0: 0, x1: 0.64, y0: 0.12, y1: 0.86 };

export type Fit = { w: number; h: number; k: number; warp: PlateWarp };

/** Each essay's dot, level with its title's first line and 20px to its left. */
const dotsBeside = (essays: HTMLElement[], origin: DOMRect) =>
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

/** Wide screens: the whole plate behind the page, bent onto it. */
function fitPage(
	{ W, H, plateDots }: PlateMeta,
	home: HTMLElement,
	essays: HTMLElement[]
): Fit {
	const w = home.clientWidth,
		h = home.clientHeight;
	const box = home.getBoundingClientRect();
	const intro = home.querySelector('[data-intro]')!.getBoundingClientRect();
	const dots = dotsBeside(essays, box);
	const dx = Math.min(...dots.map((d) => d[0]));
	const il = intro.left - box.left;
	const soma: Pt = [
		il + (dx - il) * 0.39,
		// At least one dendrite length (~125 plate px) below the bio, so the tree clears the links.
		Math.min(h * 0.85, Math.max(intro.bottom - box.top + (125 * h) / H, h * 0.678))
	];
	// The plate's empty zones beside the trunk are pinned just outside the real bio, so
	// the ink flows around the words. The bio zone is pinned on its whole bottom edge:
	// pinning only its right end let the left river rise under the last lines, where the
	// halo then visibly cut the fibres.
	const ir = intro.right - box.left + 24;
	const ib = intro.bottom - box.top + 28;
	const zones = [
		[0.06, 0.06, il - 8, intro.top - box.top],
		[0.36, 0.06, ir, intro.top - box.top],
		[0.06, 0.47, il - 8, ib],
		[0.2, 0.49, (il + ir) / 2, ib],
		[0.36, 0.5, ir, ib]
	];
	const warp = {
		src: [
			SOMA,
			...plateDots,
			...FRAME.map(([fx, fy]) => [fx * W, fy * H]),
			...zones.map(([fx, fy]) => [fx * W, fy * H])
		],
		dst: [
			soma,
			...dots,
			...FRAME.map(([fx, fy]) => [fx * w, fy * h]),
			...zones.map(([, , x, y]) => [x, y])
		],
		cells: [[...SOMA, 90], ...plateDots.map(([x, y]) => [x - 46, y, 60])]
	};
	return { w, h, k: h / H, warp };
}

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
		const range = document.createRange();
		range.selectNodeContents(el);
		for (const r of range.getClientRects())
			if (r.width > 0 && r.top < origin.bottom)
				boxes.push([r.left - origin.left, r.top - origin.top, r.width, r.height]);
	}
	return boxes;
}

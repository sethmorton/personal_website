// Where the ink plate goes on the homepage: measures the live layout (reads only) and says how
// to bend the plate so the soma, the five axon dots and the drawing's empty zones land on it.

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
export function fitFigure({ W, H }: PlateMeta, canvas: HTMLElement): Fit {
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
export function fitPage(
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

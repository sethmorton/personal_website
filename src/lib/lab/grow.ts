// The cell growing in: when a tip reaches each point of it. inkGl.ts draws what has grown at any
// moment, hair-thin and straying at the tips and swelling onto its place behind them. What has
// settled is drawn just as the finished cell is, so nothing is handed over at the end.

import type { Fibres } from './fibres';
import type { Fit } from './fit';
import { isNight } from './daylight';
import { BLOOM, SWELL, type Births } from './inkGl';
import type { PlateMeta } from './plate.worker';

const ARRIVED = 1950; // ms after first paint by which the last branch reaches its essay...
const GROW_MS = [900, 1650]; // ...growing for no less and no more than this
const STRIP_MS = 1100; // a phone's branches beside its list, once scrolled to
export const sincePaint = () =>
	performance.now() - (performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0);

/** Splits the times of all points, then all dots (as fibres.ts numbers them). */
const births = (all: Float32Array, points: number): Births => ({
	pts: all.subarray(0, points),
	dots: all.subarray(points),
	end: all.reduce((a, v) => Math.max(a, v), 0) + Math.max(SWELL, BLOOM)
});

// The cell body is there within a few frames...
const BODY = 85, // plate px
	BODY_MS = 200,
	START = 290;
/** ...then its tips set out, slowly at first and slowing again as they arrive (`u` 1). */
const pace = (u: number) => u + 0.085 * Math.sin(2 * Math.PI * u);
/** The reach of the essay reached last. */
const lastEssay = ({ reach, paths }: Fibres) =>
	Math.max(...paths.map((p) => reach[p[p.length - 1]]));

/** The cell by day: the last essay is reached soon after first paint, which was `since` ms ago. */
function arrivalBirths(fibres: Fibres, points: number, since: number) {
	const ms = Math.min(Math.max(ARRIVED - since, GROW_MS[0]), GROW_MS[1]);
	const last = lastEssay(fibres);
	const at = fibres.reach.map((r) =>
		r < BODY ? (r / BODY) * BODY_MS : START + (ms - START) * pace((r - BODY) / (last - BODY))
	);
	return births(at, points);
}

const LAND = 2200; // ms after first paint: the seed is in the ground (`fall` in Seed.svelte)
// From then on, ms: the grain swells into the cell body, the roots go down, and while they are
// still spreading the shoot sets out for the essays.
const SWOLLEN = 360,
	ROOTED = 920,
	SHOOT = 700,
	GROWN_UP = 2050;
const HURRY = 0.32; // how much sooner everything comes in a tree that is over a second late
/** Ms until the tree may start out of its seed. */
export const untilLanded = (since: number) => Math.max(0, LAND - since);

/**
 * The tree, laid out at `xy` with its soma at `foot` (css px): out of the seed come its roots,
 * and then the shoot, which goes up and branches as the cell's tips go out by day.
 */
function treeBirths(fibres: Fibres, xy: Float32Array[], foot: number[], since: number) {
	const [pts, dots] = xy,
		points = pts.length / 2;
	const last = lastEssay(fibres);
	const quick = 1 - HURRY * Math.min(1, Math.max(0, since - LAND) / 1200);
	const at = fibres.reach.map((r, i) => {
		if (r < BODY) return quick * (r / BODY) * SWOLLEN;
		const [from, j] = i < points ? [pts, i] : [dots, i - points];
		// Degrees clockwise from straight up. The lowest limb comes down below the soma too, but
		// stays further to the right than any root (TREE in fit.ts).
		const turn =
			(Math.atan2(from[2 * j] - foot[0], foot[1] - from[2 * j + 1]) * 180) / Math.PI;
		const [start, end] = turn > 137.5 || turn < -60 ? [SWOLLEN, ROOTED] : [SHOOT, GROWN_UP];
		return quick * (start + (end - start) * pace((r - BODY) / (last - BODY)));
	});
	return births(at, points);
}

/** When what `warp` lays out at `xy` grows: the cell, or the tree. */
export const growth = (
	{ fibres, w }: PlateMeta,
	xy: Float32Array[],
	{ warp }: Fit,
	since: number
) =>
	isNight() && 'dst' in warp
		? treeBirths(fibres, xy, warp.dst[0], since)
		: arrivalBirths(fibres, w.length, since);

/** The strip is the crown alone: its fibres, at `xy`, set out from where they enter it. */
export function stripBirths({ reach }: Fibres, xy: Float32Array) {
	const points = xy.length / 2;
	let first = Infinity;
	for (let i = 0; i < points; i++) if (xy[2 * i] > 0) first = Math.min(first, reach[i]);
	const last = reach.reduce((a, v) => Math.max(a, v), 0);
	return births(
		reach.map((r) => ((r - first) / (last - first)) * STRIP_MS),
		points
	);
}

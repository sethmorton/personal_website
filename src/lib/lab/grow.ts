// The cell growing in: when a tip reaches each point of it. inkGl.ts draws what has grown at any
// moment, hair-thin and straying at the tips and swelling onto its place behind them. What has
// settled is drawn just as the finished cell is, so nothing is handed over at the end.

import type { Fibres } from './fibres';
import { BLOOM, SWELL, type Births } from './inkGl';

const ARRIVED = 1950; // ms after first paint by which the last branch reaches its essay...
const GROW_MS = [900, 1650]; // ...growing for no less and no more than this
const STRIP_MS = 1100; // a phone's branches beside its list, once scrolled to
/** Ms after first paint: a cell starting later than this keeps no essay waiting... */
export const LATE = 1400;
/** ...and by then they have come out by themselves (the delay of `come` in ink.css). */
export const GAVE_UP = 2300;
export const sincePaint = () =>
	performance.now() - (performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0);

/** Splits the times of all points, then all dots (as fibres.ts numbers them). */
const births = (all: Float32Array, points: number): Births => ({
	pts: all.subarray(0, points),
	dots: all.subarray(points),
	end: all.reduce((a, v) => Math.max(a, v), 0) + Math.max(SWELL, BLOOM)
});

/**
 * The cell body is there within a few frames, then its tips set out, slowly at first and
 * slowing again as they arrive: the last essay is reached soon after first paint, which was
 * `since` ms ago.
 */
export function arrivalBirths({ reach, paths }: Fibres, points: number, since: number) {
	const BODY = 85, // plate px
		BODY_MS = 200,
		REST_MS = 90;
	const ms = Math.min(Math.max(ARRIVED - since, GROW_MS[0]), GROW_MS[1]);
	const last = Math.max(...paths.map((p) => reach[p[p.length - 1]]));
	const start = BODY_MS + REST_MS;
	const at = reach.map((r) => {
		if (r < BODY) return (r / BODY) * BODY_MS;
		const u = (r - BODY) / (last - BODY);
		return start + (ms - start) * (u + 0.085 * Math.sin(2 * Math.PI * u));
	});
	return births(at, points);
}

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

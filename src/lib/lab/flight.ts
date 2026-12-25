// The seed that goes from the tree to the cell, or back, while the light changes (daylight.ts;
// inkNeurons.ts says where from and where to). It works itself loose, hangs a moment as the
// light turns, is carried across on the wind and goes into the ground.

type Pt = [number, number]; // px on the homepage

const LEAVE_MS = 440;
const SAIL_MS = 1050;
const PLANT_MS = 320;
const STOP_MS = 140;
const LEAN = 12; // degrees its floss is blown ahead of it as it hangs

const smooth = (v: number) => {
	const u = Math.min(1, Math.max(0, v));
	return u * u * (3 - 2 * u);
};
const pose = (x: number, y: number, deg: number, scale: number | string, opacity: number) => ({
	opacity,
	transform: `translate(${x}px, ${y}px) rotate(${deg}deg) scale(${scale})`
});
/** A keyframe for every step from 0 to 1. */
const steps = (n: number, at: (u: number) => Keyframe) =>
	Array.from({ length: n + 1 }, (_, i) => at(i / n));

/** `el` draws the seed with its grain at the page's top left corner, transparent. */
export function windSeed(el: Element) {
	let flight: Animation | undefined;
	let at: Pt = [0, 0];
	let wind = 1; // to the right, or -1
	let up = false;
	/** True once it has run its course, false if something else came first. */
	const play = (frames: Keyframe[], duration: number, last = false) => {
		const before = flight;
		const mine = (flight = el.animate(frames, { duration, fill: 'forwards' }));
		before?.cancel();
		return mine.finished.then(
			() => {
				if (last) mine.cancel();
				return true;
			},
			() => false
		);
	};

	return {
		/** Whether it hangs in the air or is on its way. */
		get up() {
			return up;
		},
		/** It opens at `from`, is tugged at by the wind towards `to` (±1) and comes off. */
		async leave(from: Pt, to: number) {
			wind = to;
			at = [from[0] + wind * 14, from[1] - 30];
			const frames = steps(18, (u) => {
				const open = smooth(u / 0.3),
					free = smooth((u - 0.3) / 0.7);
				const tug = 20 * open + 6 * Math.sin(5 * Math.PI * u);
				return pose(
					from[0] + wind * 14 * free,
					from[1] - 30 * free,
					wind * (tug * (1 - free) + LEAN * free),
					0.4 + 0.6 * open,
					open
				);
			});
			up = true;
			if (!(await play(frames, LEAVE_MS))) up = false;
		},
		/** The wind takes it to `to`: along the gap between the columns, and under the bio. */
		sail(to: Pt) {
			const [x0, y0] = at;
			const [x1, y1] = wind < 0 ? [x0, to[1] - 40] : [to[0], y0 - 40];
			at = to;
			const frames = steps(36, (u) => {
				const s = 0.8 * smooth(u) + 0.2 * u,
					r = 1 - s,
					gust = Math.sin(Math.PI * u);
				return pose(
					r * r * x0 + 2 * r * s * x1 + s * s * to[0] + 9 * Math.sin(3 * Math.PI * u) * gust,
					r * r * y0 + 2 * r * s * y1 + s * s * to[1],
					wind * (LEAN * (1 - u) + 16 * gust) + 8 * Math.sin(4 * Math.PI * u) * (1 - u),
					1,
					1
				);
			});
			return play(frames, SAIL_MS);
		},
		/** Where it has landed it folds and sinks in. */
		plant() {
			up = false;
			play([pose(...at, 0, 1, 1), pose(at[0], at[1] + 5, 0, '1.15, 0.3', 0)], PLANT_MS, true);
		},
		/** It is gone, wherever it was. */
		stop() {
			if (!up) return;
			up = false;
			const { opacity, transform } = getComputedStyle(el);
			play([{ opacity, transform }, { opacity: 0, transform }], STOP_MS, true);
		}
	};
}

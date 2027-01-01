// The pointer's way through the cell by day: it plucks the fibres at even steps, and each pluck
// swings out, back past its place by a fifth, and dies. inkPlate.ts bends the ink by them.

const STEP = 48; // css px between plucks
const PULL = 7.6; // css px, before the swing below takes it to 4; about three plucks overlap
const SPEED = 1.2; // css px per ms from which it pulls no harder
const SWING = 900; // ms
const FADE = 300;
const OVER = 1500;
const LIFTED = 400; // ms without a step after which the hand starts afresh

/** Keeps the latest `most` plucks. */
export function pluckedBy(most: number) {
	const hand = { x: 0, y: 0, t: -Infinity };
	let plucks: { x: number; y: number; dx: number; dy: number; t: number }[] = [];
	return {
		get any() {
			return plucks.length > 0;
		},
		clear() {
			plucks.length = 0;
			hand.t = -Infinity;
		},
		/** The pointer is at (x, y), css px on the figure: whether that plucked anything. */
		move(x: number, y: number, t = performance.now()) {
			const ms = t - hand.t,
				dx = x - hand.x,
				dy = y - hand.y,
				L = Math.hypot(dx, dy);
			const held = ms < LIFTED;
			if (held && L < STEP) return false;
			if (held) {
				const n = Math.min(most, Math.floor(L / STEP));
				const pull = (PULL * Math.min(1, L / Math.max(ms, 1) / SPEED)) / L;
				for (let s = 1; s <= n; s++)
					plucks.push({
						x: hand.x + (dx * s) / n,
						y: hand.y + (dy * s) / n,
						dx: dx * pull,
						dy: dy * pull,
						t
					});
				plucks = plucks.slice(-most);
			}
			Object.assign(hand, { x, y, t });
			return held;
		},
		/** x, y and the drag there of each pluck at `now`, for the plate's shader. */
		at(now: number) {
			plucks = plucks.filter(({ t }) => now - t < OVER);
			return plucks.flatMap(({ x, y, dx, dy, t }) => {
				const ms = Math.max(0, now - t);
				const swing = Math.sin((2 * Math.PI * ms) / SWING) * Math.exp(-ms / FADE);
				return [x, y, dx * swing, dy * swing];
			});
		}
	};
}

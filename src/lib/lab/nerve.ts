// An essay's branch of the homepage cell and the nerve in that essay's margin (BlogToc.svelte)
// are one fibre. Following the essay, its branch lets go of the cell, draws its twigs and
// stipple into a single line and straightens into the margin, where the sections bud off it;
// coming back, the line bends home and the cell takes it in again. The fibre is drawn on a
// canvas above both pages while it is between them, and is hidden on each page meanwhile.

import { tick } from 'svelte';
import { selectedWriting } from '$lib/data/writing';
import { APART, inkBatch, type Current, type Ink, type Laid, type Sheet } from './inkGl';
import { rgb, STILL, theSurface, type Plate } from './surface';

/** One essay's branch as the homepage draws it. */
export type Branch = {
	plate: Plate;
	essay: number;
	/** Where the whole drawing is, on a sheet the size of the page, set at its window place. */
	laid: Laid;
	sheet: Sheet;
	current: Current;
};
/** The homepage cell (inkNeurons.ts), while it is mounted. */
export type Cell = {
	/** Stops drawing essay `e`'s branch and hands it over, to leave or to come `back`. */
	release(e: number, back: boolean): Branch | undefined;
	/** Draws the whole cell again. */
	rejoin(): void;
};
let cell: Cell | undefined;
/** Set while a fibre waits to come back to a cell that is not drawn yet. */
let onCell: (() => void) | undefined;

const MS = 720;
const LAG = 0.35; // how much later one end of the line moves than the other
const SAMPLES = 72;

let stop: (() => void) | undefined; // drops the fibre wherever it is

/** The homepage announces its cell once it is drawn; the result withdraws it. */
export function cellReady(c: Cell) {
	cell = c;
	onCell?.();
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
		pale: rgb(getComputedStyle(line).stroke),
		ink: rgb(getComputedStyle(inked).stroke),
		width: parseFloat(getComputedStyle(line).strokeWidth),
		/** The part of the line, from its top, that reading has inked. */
		unread: 1 - clamp(read / total),
		flip: false
	};
}
type Margin = NonNullable<ReturnType<typeof readMargin>>;
/** The same line from the top down, for a branch that runs down to its essay: no end passes the other. */
const flipped = (m: Margin): Margin => ({ ...m, at: m.at.toReversed(), flip: true });

/** The branch's own line, smoothed through its stipple: SAMPLES + 1 window px points. */
function homeLine({ plate, essay, laid, sheet: { x, y } }: Branch) {
	const { fibres, w } = plate.meta;
	const path = fibres.paths[essay],
		{ xy, dotXY } = laid;
	const raw = Array.from(path, (i) => {
		const j = i - w.length;
		return j < 0 ? [xy[2 * i], xy[2 * i + 1]] : [dotXY[2 * j], dotXY[2 * j + 1]];
	});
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
 * Where a point of the fibre at `s` (0..1, from the cell's end) and at `x`, `y` on the homepage
 * is at `p`, for a line whose middle is at `mid` there. The line goes across and takes its
 * margin's shape first, both ways, while the words it passes are still hidden (see `fly`), so
 * it never bunches up; its middle moves up or down the margin at leisure. On phones it only
 * does that inside the gutter, so there coming back is going, reversed.
 */
function place(m: Margin, mid: number, s: number, x: number, y: number, p: number, out: boolean) {
	const phone = innerWidth <= 760; // as in ink.css
	const cross = phone ? 0.32 : 0.42;
	const ease = (t: number, end: number) => smooth(0, 1, t * (1 + LAG) - LAG * end);
	const across = out || phone ? ease(p / cross, s) : 1 - ease((1 - p) / cross, 1 - s);
	const down = smooth(phone ? 0.2 : 0, 0.8, p);
	const n = Math.min(s * SAMPLES, SAMPLES - 1e-6),
		j = n | 0;
	const to = (c: number) => m.at[j][c] + (m.at[j + 1][c] - m.at[j][c]) * (n - j);
	const end = (m.at[0][1] + m.at[SAMPLES][1]) / 2;
	return [
		x + (to(0) - x) * across,
		mid + (end - mid) * down + (y - mid) * (1 - across) + (to(1) - end) * across
	];
}

/** The margin nerve's line through `line`, inked as far as it has been read. */
function lineInk(line: number[][], { unread, flip }: Margin, out: Ink) {
	const turn = Math.round(unread * SAMPLES);
	line.forEach((at, n) => {
		const before = line[Math.max(n - 1, 0)],
			after = line[Math.min(n + 1, SAMPLES)];
		const inked = turn < SAMPLES && (flip ? n <= SAMPLES - turn : n >= turn) ? 1 : 0;
		const row = [
			...before,
			...at,
			...after,
			1,
			1,
			inked,
			inked,
			0,
			0,
			0,
			0,
			0,
			APART,
			0,
			0,
			0,
			1,
			inked
		];
		out.pieces.set(row, n * row.length);
	});
	return out;
}

/**
 * Lifts branch `b` onto the nerve's canvas. The result draws it at `p` on its way to margin `m`:
 * 0 is the branch exactly as the homepage draws it, 1 the margin's line. `out` is whether it is
 * leaving the homepage. It returns the line the fibre follows, in window px.
 */
function carrier({ plate, essay, laid, sheet, current }: Branch, home: number[][]) {
	const { meta, points } = plate,
		{ foot } = meta.fibres,
		surface = theSurface('nerve');
	// Palest first: the darker shows where fibres cross.
	const all = points.at.filter((i) => meta.b[i] === essay).sort((p, q) => meta.a[p] - meta.a[q]),
		beads = points.beads.filter((j) => meta.dots[j * 7 + 6] === essay);
	// Where a twig from one side meets one from another they part, or they would stretch.
	const own = all.filter((i) => {
		const [p, q] = points.near(i);
		return Math.abs(foot[p] - foot[q]) <= 0.1;
	});
	const touched = [...new Set([...all].flatMap((i) => [i, ...points.near(i)]))];
	const sway = laid.sway && meta.sway.slice(),
		dotSway = laid.dotSway && meta.dotSway.slice();
	const moved: Laid = { xy: laid.xy.slice(), dotXY: laid.dotXY.slice(), sway, dotSway };
	const batch = {
		whole: inkBatch(all.length, beads.length),
		own: inkBatch(own.length, beads.length)
	};
	const line = inkBatch(SAMPLES + 1, 0);
	const mid = (home[0][1] + home[SAMPLES][1]) / 2;
	Object.assign(surface.sheet, sheet, { w: innerWidth, h: innerHeight });

	return (m: Margin, p: number, out: boolean) => {
		const full = 1 - smooth(0.04, 0.45, p); // of the twigs, the swellings and the stipple
		if (full > 0) {
			const move = (from: Float32Array, to: Float32Array, i: number, s: number) => {
				const [x, y] = [from[2 * i] + sheet.x, from[2 * i + 1] + sheet.y];
				const [X, Y] = place(m, mid, s, x, y, p, out);
				to[2 * i] = X - sheet.x;
				to[2 * i + 1] = Y - sheet.y;
			};
			for (const i of touched) {
				move(laid.xy, moved.xy, i, foot[i]);
				if (sway) sway[i] = meta.sway[i] * full;
			}
			for (const j of beads) {
				move(laid.dotXY, moved.dotXY, j, foot[meta.w.length + j]);
				if (dotSway) dotSway[j] = meta.dotSway[j] * full;
			}
			const [at, ink] = p > 0 ? [own, batch.own] : [all, batch.whole];
			surface.ink('plate', points.fill(ink, at, beads, moved));
		}
		const course = home.map(([x, y], n) => place(m, mid, n / SAMPLES, x, y, p, out));
		const on = course.map(([x, y]) => [x - sheet.x, y - sheet.y]);
		surface.ink('line', lineInk(on, m, line));
		const width = m.width * smooth(0, 0.35, p);
		const { pale, ink } = m;
		surface.draw({
			...STILL,
			current,
			full,
			line: p > 0 ? { width, pale, ink, tint: smooth(0.6, 1, p) } : undefined
		});
		return course;
	};
}

/** The nerve in margin `m`, lifted off its page before the cell it returns to is there. */
function drawMargin(m: Margin) {
	const surface = theSurface('nerve');
	const place = { w: innerWidth, h: innerHeight, dpr: devicePixelRatio || 1, x: 0, y: 0 };
	Object.assign(surface.sheet, place, { feather: 0 });
	surface.ink('line', lineInk(m.at, m, inkBatch(SAMPLES + 1, 0)));
	const { width, pale, ink } = m;
	surface.draw({ ...STILL, full: 0, line: { width, pale, ink, tint: 1 } });
}

let prepared = false;
/** Gets the nerve's canvas ready ahead of time, so that following an essay does not wait for it. */
export function prepare() {
	if (prepared || stop) return;
	prepared = true;
	const m = {
		at: Array.from({ length: SAMPLES + 1 }, () => [0, 0]),
		pale: [0, 0, 0],
		ink: [0, 0, 0]
	};
	drawMargin({ ...m, width: 1, unread: 1, flip: false });
}

/**
 * The words of the page being entered that the line passes, hidden (BlogToc.svelte) until it
 * has. On phones the homepage's are not in its way.
 */
function wordsAhead(out: boolean) {
	if (!out && innerWidth <= 760) return;
	const el = document.querySelector(out ? '.post-content' : '[data-intro]');
	if (!el) return;
	const { left, right, top, bottom } = el.getBoundingClientRect();
	const pad = parseFloat(getComputedStyle(el).paddingLeft);
	return { left: left + pad - 6, right: right - pad + 6, top, bottom };
}

/**
 * A canvas over the whole window; the page underneath hides its own copy of the fibre. The
 * root's `data-nerve` says how far it is: `out` or `back` (words in its way), `clear` of them,
 * then `near` its place in the margin.
 */
function lift(state: 'out' | 'back') {
	const { canvas } = theSurface('nerve');
	canvas.className = 'nerve';
	document.body.append(canvas);
	document.documentElement.dataset.nerve = state;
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
	const fly = (b: Branch, margin: Margin, out: boolean) => {
		const home = homeLine(b),
			draw = carrier(b, home),
			m = home[0][1] < home[SAMPLES][1] ? flipped(margin) : margin,
			words = wordsAhead(out),
			state = document.documentElement.dataset;
		let t0 = 0;
		const step = (now: number) => {
			t0 ||= now;
			const u = (now - t0) / MS;
			if (u >= 1) return drop();
			// Sections may start to bud where the line already lies.
			if (out && u > 0.72) state.nerve = 'near';
			const line = draw(m, out ? u : 1 - u, out);
			const over = ([x, y]: number[]) =>
				words && x > words.left && x < words.right && y > words.top && y < words.bottom;
			if (state.nerve !== 'near' && !line.some(over)) state.nerve = 'clear';
			raf = requestAnimationFrame(step);
		};
		draw(m, out ? 0 : 1, out);
		raf = requestAnimationFrame(step);
	};
	return { drop, fly, signal: off.signal };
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
		if (essay(to) < 0 || !theSurface('nerve').alive) return;
		const branch = cell?.release(essay(to), false);
		if (!branch) return;
		const { drop, fly } = lift('out');
		stop = drop;
		// Until there is a margin to go to, its own place will do: at p = 0 none of it shows.
		const at = homeLine(branch);
		const still = { at, pale: [0, 0, 0], ink: [0, 0, 0], width: 0, unread: 1, flip: false };
		carrier(branch, at)(still, 0, true);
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
		if (!theSurface('nerve').alive) return;
		const { drop, fly, signal } = lift('back');
		stop = drop;
		drawMargin(margin);
		// The homepage waits a moment for its cell, so the line always has somewhere to go.
		const arrive = async () => {
			// Its blossom opens again when the branch is home (Blossom.svelte).
			const { classList } = document.querySelector(`[data-essay='${essay(from)}']`)!;
			classList.add('away');
			signal.addEventListener('abort', () => classList.remove('away'));
			if (!cell)
				await new Promise<void>((r) => {
					onCell = r;
					setTimeout(r, 450);
				});
			if (stop !== drop) return;
			const branch = cell?.release(essay(from), true);
			if (branch) fly(branch, margin, false);
			else drop();
		};
		return { arrive, drop };
	}
}

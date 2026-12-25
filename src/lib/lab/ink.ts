// Renderer and warp for the homepage ink plate (src/lib/lab/trace.json): Cajal's giant
// pyramidal cell of the hippocampus (1899, Wellcome L0040799), traced by
// scripts/build-cajal-trace.py. Strokes are centerlines with per-point width and ink level,
// dots its varicosities, stipple and essay terminals; a thin-plate spline bends the plate
// onto the live page layout, and a slow current sways its outer fibres.

/** Plate px (1586×992): the main soma; must match SOMA in scripts/build-cajal-trace.py. */
export const SOMA: [number, number] = [425, 672];
/**
 * Per point: `c` cell (always 0: the plate is the one cell), `d` distance along the fibres
 * from the soma in plate px, `b` the essay terminal it leads to (0..4 top to bottom; 8 +
 * bitmask on trunk the terminals share; 5 any other fibre).
 */
export type Stroke = {
	pts: number[];
	w: number[];
	a: number[];
	c: Int8Array;
	d: Int16Array;
	b: Int8Array;
};
/**
 * Plate coordinates are 0..1; `pal` is the plate's RGB at each ink-coverage step. Dots are
 * [x, y, r, a, c, d, b]; `terminals[i]` is essay i's dot [x, y, d] (also one of the dots).
 */
export type Trace = {
	W: number;
	H: number;
	bg: number[];
	pal: number[][];
	strokes: Stroke[];
	dots: number[][];
	terminals: number[][];
};
/** Plate coordinates in, canvas px out. */
export type Warp = (x: number, y: number) => [number, number];

/** A per-stroke field stored as one int when constant along the stroke. */
type Field = number | number[];
/**
 * File form: coords delta-coded ints over q, w in 0.2px, a in 1/50, d whole px delta-coded;
 * strokes [pts, w, a, c, d, b], dots [x, y, r*10, a*100, c, d, b], terminals [x, y, d].
 */
export type Packed = Omit<Trace, 'strokes' | 'dots' | 'terminals'> & {
	q: number;
	strokes: [number[], number[], number[], Field, number[], Field][];
	dots: number[][];
	terminals: number[][];
};

export function decode(j: Packed): Trace {
	const Q = j.q;
	const undelta = (d: number[]) => {
		const o = new Array<number>(d.length);
		let x = 0,
			y = 0;
		for (let i = 0; i < d.length; i += 2) {
			x += d[i];
			y += d[i + 1];
			o[i] = x / Q;
			o[i + 1] = y / Q;
		}
		return o;
	};
	return {
		...j,
		strokes: j.strokes.map(([p, w, a, c, d, b]) => {
			const dist = new Int16Array(w.length);
			for (let i = 0, v = 0; i < w.length; i++) dist[i] = v += d[i];
			return {
				pts: undelta(p),
				w: w.map((v) => v / 5),
				a: a.map((v) => v / 50),
				c: Int8Array.from(Array.isArray(c) ? c : new Array<number>(w.length).fill(c)),
				d: dist,
				b: Int8Array.from(Array.isArray(b) ? b : new Array<number>(w.length).fill(b))
			};
		}),
		dots: j.dots.map((d) => [d[0] / Q, d[1] / Q, d[2] / 10, d[3] / 100, d[4], d[5], d[6]]),
		terminals: j.terminals.map(([x, y, d]) => [x / Q, y / Q, d])
	};
}

/** The terminals a main-cell point's `b` leads to (several on the shared trunk). */
export function terminals(b: number): number[] {
	return b < 8 ? [b] : [0, 1, 2, 3, 4].filter((i) => ((b - 8) >> i) & 1);
}

/** The plate's own ink colour at coverage `a` (0 paper .. 1 full ink). */
export function inkColor(pal: number[][], a: number) {
	const n = pal.length - 1,
		f = Math.min(Math.max(a, 0), 1) * n,
		i = Math.min(f | 0, n - 1),
		u = f - i;
	const c = (j: number) => (pal[i][j] + (pal[i + 1][j] - pal[i][j]) * u) | 0;
	return `rgb(${c(0)},${c(1)},${c(2)})`;
}

/** Ink levels the batched drawing quantises to (0..INK). */
const INK = 63;

/** The plate's colour at each of the INK + 1 ink levels, built once per plate. */
export function inkColors(pal: number[][]) {
	return Array.from({ length: INK + 1 }, (_, i) => inkColor(pal, i / INK));
}

/**
 * The plate flattened: per-point arrays, stroke s spans start[s]..start[s+1]-1; dots stride 7;
 * `term[j]` the essay whose terminal dot j is, or -1.
 */
export type Flat = {
	pal: number[][];
	start: Uint32Array;
	w: Float32Array;
	a: Float32Array;
	d: Int16Array;
	b: Int8Array;
	dots: Float32Array;
	term: Int8Array;
};

export function flatten(t: Trace): Flat {
	const n = t.strokes.reduce((s, st) => s + st.w.length, 0);
	const f: Flat = {
		pal: t.pal,
		start: new Uint32Array(t.strokes.length + 1),
		w: new Float32Array(n),
		a: new Float32Array(n),
		d: new Int16Array(n),
		b: new Int8Array(n),
		dots: Float32Array.from(t.dots.flat()),
		term: Int8Array.from(t.dots, ([x, y]) =>
			t.terminals.findIndex(([tx, ty]) => tx === x && ty === y)
		)
	};
	let p = 0;
	t.strokes.forEach((s, i) => {
		f.start[i] = p;
		f.w.set(s.w, p);
		f.a.set(s.a, p);
		f.d.set(s.d, p);
		f.b.set(s.b, p);
		p += s.w.length;
	});
	f.start[t.strokes.length] = p;
	return f;
}

const smoothstep = (a: number, b: number, x: number) => {
	const u = Math.min(Math.max((x - a) / (b - a), 0), 1);
	return u * u * (3 - 2 * u);
};

/**
 * How freely each point and dot may sway, 0..1: held near the soma and within reach of the
 * essay terminals `ends` (plate px), free out along the fibres.
 */
export function swayWeights(t: Trace, ends: number[][]) {
	const weight = (x: number, y: number, d: number) => {
		const free = smoothstep(260, 560, d);
		let near = Infinity;
		for (const [ex, ey] of ends) near = Math.min(near, Math.hypot(x - ex, y - ey));
		const v = free * smoothstep(24, 130, near);
		return v < 0.01 ? 0 : v;
	};
	const pts: number[] = [];
	for (const s of t.strokes)
		for (let i = 0; i < s.w.length; i++)
			pts.push(weight(s.pts[2 * i] * t.W, s.pts[2 * i + 1] * t.H, s.d[i]));
	return {
		pts: Float32Array.from(pts),
		dots: Float32Array.from(t.dots, ([x, y, , , , d]) => weight(x * t.W, y * t.H, d))
	};
}

/**
 * Curve pieces (point triples i0, i, i1) batched by ink (key >> 10, of INK) and width
 * (key & 1023, eighths of a px); or dots (indices) batched by ink (key).
 */
export type Pieces = Map<number, Uint32Array>;

/**
 * Batches the curve pieces of the points `pick` accepts. Point i's piece runs from the midpoint
 * before it to the midpoint after it (a stroke's own ends at its first and last point): a
 * smooth curve, not a polyline. Ink is eased along each stroke ([1,2,1]): the tracer's
 * per-point steps otherwise show as bands at full device resolution. Sub-pixel strands keep
 * their ink mass (width × ink) but never go below 0.7px. `k` is canvas px per plate px;
 * `boost[b]` thickens main-cell fibres leading to terminal b (learned paths), 1 leaves them.
 */
export function pieces(f: Flat, k: number, boost: number[], pick: (i: number) => boolean): Pieces {
	const groups = new Map<number, number[]>();
	for (let s = 0; s + 1 < f.start.length; s++) {
		const s0 = f.start[s],
			s1 = f.start[s + 1] - 1;
		for (let i = s0; s1 > s0 && i <= s1; i++) {
			if (!pick(i)) continue;
			const i0 = Math.max(i - 1, s0),
				i1 = Math.min(i + 1, s1);
			const ink = i === s0 || i === s1 ? f.a[i] : (f.a[i0] + 2 * f.a[i] + f.a[i1]) / 4;
			const g = terminals(f.b[i]).reduce((m, j) => Math.max(m, boost[j]), 1);
			const w = ((f.w[i0] + 2 * f.w[i] + f.w[i1]) / 4) * k * g,
				a = Math.min(1, ink * (0.6 + 0.4 * g));
			const lw = Math.max(w, 0.7);
			const key =
				Math.round(Math.min(1, (a * w) / lw) * INK) * 1024 + Math.min(1023, Math.round(lw * 8));
			let list = groups.get(key);
			if (!list) groups.set(key, (list = []));
			list.push(i0, i, i1);
		}
	}
	return new Map([...groups].map(([key, list]) => [key, Uint32Array.from(list)]));
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/**
 * Strokes batched pieces at `xy` (every stroke point in canvas px, strokes concatenated) in
 * `colors` (inkColors). Composite with 'darken' so joints never bead.
 */
export function strokePieces(ctx: Ctx, colors: string[], batches: Pieces, xy: Float32Array) {
	ctx.lineCap = 'round';
	for (const [key, list] of batches) {
		ctx.strokeStyle = colors[key >> 10];
		ctx.lineWidth = (key & 1023) / 8;
		ctx.beginPath();
		for (let n = 0; n < list.length; n += 3) {
			const a = 2 * list[n],
				b = 2 * list[n + 1],
				c = 2 * list[n + 2];
			ctx.moveTo((xy[a] + xy[b]) / 2, (xy[a + 1] + xy[b + 1]) / 2);
			ctx.quadraticCurveTo(xy[b], xy[b + 1], (xy[b] + xy[c]) / 2, (xy[b + 1] + xy[c + 1]) / 2);
		}
		ctx.stroke();
	}
}

/** Batches the dots `pick` accepts by ink. */
export function dotPieces(f: Flat, pick: (j: number) => boolean): Pieces {
	const groups = new Map<number, number[]>();
	for (let j = 0; j < f.term.length; j++) {
		if (!pick(j)) continue;
		const key = Math.round(f.dots[j * 7 + 3] * INK);
		let list = groups.get(key);
		if (!list) groups.set(key, (list = []));
		list.push(j);
	}
	return new Map([...groups].map(([key, list]) => [key, Uint32Array.from(list)]));
}

/**
 * Fills batched dots at `dotXY` (canvas px) as solid beads, source-over: under 'darken' the
 * fibres running into them show through as stripes. `k` is canvas px per plate px.
 */
export function fillDots(
	ctx: Ctx,
	colors: string[],
	batches: Pieces,
	dots: Float32Array,
	dotXY: Float32Array,
	k: number
) {
	ctx.globalCompositeOperation = 'source-over';
	for (const [key, list] of batches) {
		ctx.fillStyle = colors[key];
		ctx.beginPath();
		for (const j of list) {
			const x = dotXY[2 * j],
				y = dotXY[2 * j + 1],
				r = dots[j * 7 + 2] * k;
			ctx.moveTo(x + r, y);
			ctx.arc(x, y, r, 0, Math.PI * 2);
		}
		ctx.fill();
	}
}

/**
 * Clears ink back to paper (canvas px, `w`×`h`): a soft halo under every line of text
 * (`halo` boxes [x, y, w, h]; five growing rects at low alpha stack into a feathered edge, as
 * canvas `filter` blur is not in Safari) and, if `feather`, a fade at the top and bottom.
 */
export function clearPaper(ctx: Ctx, w: number, h: number, halo: number[][], feather: number) {
	ctx.globalCompositeOperation = 'destination-out';
	ctx.fillStyle = 'rgba(0,0,0,0.4)';
	for (const [x, y, rw, rh] of halo)
		for (let e = 0; e < 5; e++) ctx.fillRect(x - 2 - e * 3, y - e * 2, rw + 4 + e * 6, rh + e * 4);
	if (feather > 0)
		for (const [from, to] of [
			[0, feather],
			[h, h - feather]
		]) {
			const grad = ctx.createLinearGradient(0, from, 0, to);
			grad.addColorStop(0, 'rgba(0,0,0,1)');
			grad.addColorStop(1, 'rgba(0,0,0,0)');
			ctx.fillStyle = grad;
			ctx.fillRect(0, Math.min(from, to), w, feather);
		}
	ctx.globalCompositeOperation = 'source-over';
}

/**
 * What the tree leaves out of the cell, as outlines on the plate (px). Cajal drew it flat, so
 * limbs cross and thin fibres run from one to the next; a tree's fork once and go their own way.
 */
const PRUNED = [
	// The axon, which loops back from the trunk to the roots: upright it would stand on stilts.
	[440, 900, 440, 800, 566, 673, 590, 676, 660, 706, 688, 706, 700, 722, 710, 900],
	// Limbs that cross between the two lowest ones.
	[566, 627, 596, 629, 596, 641, 570, 640],
	[598, 634, 640, 627, 665, 621, 690, 620, 700, 624, 662, 654, 645, 654, 615, 647, 600, 645],
	// Thin fibres strung between limbs, from the trunk outwards.
	[586, 600, 597, 600, 593, 616, 586, 616],
	[663, 582, 668, 582, 684, 596, 676, 598],
	[696, 534, 706, 534, 714, 560, 702, 560],
	[710, 570, 728, 567, 734, 562, 734, 575, 720, 593, 712, 592],
	[698, 623, 708, 623, 709, 655, 702, 655],
	[724, 625, 755, 618, 764, 616, 768, 632, 738, 645, 724, 630],
	[738, 516, 758, 502, 762, 508, 744, 521],
	[781, 551.5, 797, 551.5, 797, 560, 781, 560]
];
/** Whether a place on the plate is left out of the tree. */
export const isPruned = (x: number, y: number) =>
	PRUNED.some((edge) => {
		let inside = false;
		for (let i = 0; i < edge.length; i += 2) {
			const [ax, ay] = [edge[i], edge[i + 1]],
				[bx, by] = [edge.at(i - 2)!, edge.at(i - 1)!];
			if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) inside = !inside;
		}
		return inside;
	});

/** Thin-plate spline (Bookstein 1989): exact at the anchors, minimal bending elsewhere. */
export function tps(src: number[][], dst: number[][]): Warp {
	const n = src.length,
		N = n + 3;
	const U = (r2: number) => (r2 === 0 ? 0 : r2 * Math.log(r2));
	const M: number[][] = Array.from({ length: N }, () => new Array<number>(N).fill(0));
	for (let i = 0; i < n; i++) {
		for (let j = 0; j < n; j++)
			M[i][j] = U((src[i][0] - src[j][0]) ** 2 + (src[i][1] - src[j][1]) ** 2);
		M[i][n] = M[n][i] = 1;
		M[i][n + 1] = M[n + 1][i] = src[i][0];
		M[i][n + 2] = M[n + 2][i] = src[i][1];
	}
	// Gaussian elimination with partial pivoting.
	const solve = (b: number[]) => {
		const A = M.map((r, i) => [...r, b[i]]);
		for (let c = 0; c < N; c++) {
			let p = c;
			for (let r = c + 1; r < N; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
			[A[c], A[p]] = [A[p], A[c]];
			for (let r = 0; r < N; r++) {
				if (r === c) continue;
				const f = A[r][c] / A[c][c];
				for (let k = c; k <= N; k++) A[r][k] -= f * A[c][k];
			}
		}
		return A.map((r, i) => r[N] / r[i]);
	};
	const wx = solve([...dst.map((d) => d[0]), 0, 0, 0]),
		wy = solve([...dst.map((d) => d[1]), 0, 0, 0]);
	return (x, y) => {
		let X = wx[n] + wx[n + 1] * x + wx[n + 2] * y,
			Y = wy[n] + wy[n + 1] * x + wy[n + 2] * y;
		for (let i = 0; i < n; i++) {
			const u = U((x - src[i][0]) ** 2 + (y - src[i][1]) ** 2);
			X += wx[i] * u;
			Y += wy[i] * u;
		}
		return [X, Y];
	};
}

/**
 * TPS where each listed cell ([x, y, radius, turn] in src units and radians) moves as a rigid
 * similarity with scale k to where the plain warp sends its centre: somata stay round and
 * arbors keep their proportions, so only the space between cells stretches.
 */
export function rigidTps(src: number[][], dst: number[][], cells: number[][], k: number): Warp {
	const base = tps(src, dst),
		s = [...src],
		d = [...dst];
	for (const [cx, cy, r, turn = 0] of cells) {
		const [X, Y] = base(cx, cy);
		for (let a = 0; a < 6; a++) {
			const t = (a * Math.PI) / 3;
			s.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]);
			d.push([X + Math.cos(t + turn) * r * k, Y + Math.sin(t + turn) * r * k]);
		}
	}
	return tps(s, d);
}

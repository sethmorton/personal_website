// Makes src/lib/lab/trace.json one connected cell, in place: a branch the tracer cut off is
// grown back into the fibre or stipple it came from, and loose specks and smudges are dropped.
// Run by scripts/build-cajal-trace.py on each fresh trace.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = new URL('../src/lib/lab/trace.json', import.meta.url);
const SOMA = [425, 672]; // plate px, as in src/lib/lab/ink.ts
const REACH = 75; // plate px: the widest gap a branch is grown back over...
const SHARE = 1.2; // ...and at most this many times the branch's own length
const BREAK = 16; // plate px: the widest break in a line that is closed where it is
const AHEAD = 0.8; // ...cosine of the angle that counts as straight (a limb's stipple may lie to the side)
const TOUCH = 0.5; // plate px of slack between two fibres that touch
const GRAIN = 5; // ...and between specks of stipple, which read as one limb
const SMUDGE = 20; // plate px: loose pieces shorter than this...
const FAINT = 0.35; // ...with no more ink than this (ink × width up to 1) are not fibres
const STEP = 5; // plate px between the points of a new stretch
const CELL = 16;

const j = JSON.parse(readFileSync(FILE, 'utf8'));
const { q: Q, W, H } = j;
const at = (v, i) => (Array.isArray(v) ? v[i] : v);

/** Strokes as points {x, y, w, a, d, b} in plate px. */
const strokes = j.strokes.map(([p, w, a, , d, b]) => {
	let x = 0,
		y = 0,
		dist = 0;
	return w.map((width, i) => {
		x += p[2 * i];
		y += p[2 * i + 1];
		dist += d[i];
		return { x: (x / Q) * W, y: (y / Q) * H, w: width / 5, a: a[i] / 50, d: dist, b: at(b, i) };
	});
});
const specks = j.dots.map(([x, y, r, a, , d, b]) => {
	return { x: (x / Q) * W, y: (y / Q) * H, w: r / 5, a: a / 100, d, b };
});
const gap = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const lengthOf = (s) => s.slice(1).reduce((sum, p, i) => sum + gap(p, s[i]), 0);

/** Every part (strokes, then specks) sampled each plate px, in a grid. */
const samples = [...strokes, ...specks.map((p) => [p])].flatMap((s, part) =>
	s.flatMap((p, i) => {
		const q = s[i + 1] ?? p,
			n = Math.max(1, Math.ceil(gap(p, q)));
		const mix = (k, u) => p[k] + (q[k] - p[k]) * u;
		return Array.from({ length: n }, (_, m) => {
			const u = m / n;
			return { ...p, x: mix('x', u), y: mix('y', u), w: mix('w', u), d: mix('d', u), part };
		});
	})
);
const grid = Map.groupBy(samples, (p) => `${Math.floor(p.x / CELL)},${Math.floor(p.y / CELL)}`);
function* near(p, r) {
	const n = Math.ceil(r / CELL),
		cx = Math.floor(p.x / CELL),
		cy = Math.floor(p.y / CELL);
	for (let gx = cx - n; gx <= cx + n; gx++)
		for (let gy = cy - n; gy <= cy + n; gy++) yield* grid.get(`${gx},${gy}`) ?? [];
}

const parent = Array.from({ length: strokes.length + specks.length }, (_, i) => i);
const find = (i) => {
	while (parent[i] !== i) i = parent[i] = parent[parent[i]];
	return i;
};
const isSpeck = (part) => part >= strokes.length;
for (const p of samples)
	for (const q of near(p, CELL)) {
		const slack = isSpeck(p.part) && isSpeck(q.part) ? GRAIN : TOUCH;
		if (gap(p, q) <= (p.w + q.w) / 2 + slack) parent[find(p.part)] = find(q.part);
	}
const core = samples.reduce((a, p) => {
	const from = (q) => Math.hypot(q.x - SOMA[0], q.y - SOMA[1]);
	return from(p) < from(a) ? p : a;
}).part;
const onCell = (part) => find(part) === find(core);

/** Both ends of a stroke, and which way each is heading. */
const endsOf = (s) =>
	[
		[s[0], s[1]],
		[s.at(-1), s.at(-2)]
	].map(([end, next]) => {
		const l = gap(end, next) || 1;
		return { end, dir: [(end.x - next.x) / l, (end.y - next.y) / l] };
	});
/** How straight ahead `to` is, -1..1. */
const aim = ({ end, dir }, to) =>
	(dir[0] * (to.x - end.x) + dir[1] * (to.y - end.y)) / (gap(end, to) || 1);

/** The best way from a loose branch back to the cell: from one of its ends, rootward, unkinked. */
function wayBack(branch) {
	const root = Math.min(...branch.flat().map((p) => p.d));
	let best;
	for (const s of branch)
		for (const { end, dir } of endsOf(s))
			for (const to of near(end, REACH)) {
				const away = gap(end, to);
				if (away > REACH || to.d >= end.d || !onCell(to.part)) continue;
				const cost =
					away * (1.6 - 0.6 * aim({ end, dir }, to)) +
					Math.abs(end.d - to.d - away) / 4 +
					(end.d - root) * 2;
				if (!best || cost < best.cost) best = { cost, away, end, to, dir };
			}
	return best;
}

/** A new stretch from the cell out to a branch's end, leaving it the way it was heading. */
function stretch({ away, end, to, dir }) {
	const n = Math.max(1, Math.ceil(away / STEP)),
		bend = [end.x + (dir[0] * away) / 2, end.y + (dir[1] * away) / 2];
	return Array.from({ length: n + 1 }, (_, i) => {
		const u = i / n,
			curve = (p, c, q) => (1 - u) ** 2 * p + 2 * u * (1 - u) * c + u ** 2 * q;
		return {
			x: curve(to.x, bend[0], end.x),
			y: curve(to.y, bend[1], end.y),
			w: Math.min(Math.max(1, end.w), 1.6),
			a: Math.max(0.6, end.a),
			d: Math.round(to.d + (end.d - to.d) * u),
			b: end.b
		};
	});
}

const added = [];
const smudges = new Set();
for (const parts of Map.groupBy(strokes.keys(), find).values()) {
	const pieces = parts.map((i) => strokes[i]);
	const ink = Math.max(...pieces.flat().map((p) => p.a * Math.min(1, p.w)));
	const length = pieces.reduce((sum, s) => sum + lengthOf(s), 0);
	if (!onCell(parts[0]) && length < SMUDGE && ink <= FAINT) for (const i of parts) smudges.add(i);
}
// Breaks in a line are closed first: where two ends face each other, or a fibre's rootward end
// stops short of what is ahead. Outer tips stay free.
const tips = new Set(strokes.flatMap((s) => [s[0], s.at(-1)]).map((p) => `${p.x},${p.y}`));
strokes.forEach((s, part) => {
	if (smudges.has(part)) return;
	for (const { end, dir } of endsOf(s)) {
		const rootward = end.d <= Math.min(s[0].d, s.at(-1).d);
		let best;
		for (const to of near(end, BREAK)) {
			if (to.part === part || smudges.has(to.part)) continue;
			const away = gap(end, to);
			if (away <= (end.w + to.w) / 2 + TOUCH) {
				best = undefined; // no break
				break;
			}
			if (rootward ? to.d >= end.d : !tips.has(`${to.x},${to.y}`)) continue;
			if (away > (best?.away ?? BREAK) || aim({ end, dir }, to) < (isSpeck(to.part) ? 0 : AHEAD))
				continue;
			best = { away, end, to, dir };
		}
		if (!best) continue;
		added.push(stretch(best));
		parent[find(part)] = find(best.to.part);
	}
});
// The nearest branch goes back first, as others may hang on it.
for (;;) {
	const loose = Map.groupBy(
		[...strokes.keys()].filter((i) => !onCell(i) && !smudges.has(i)),
		find
	);
	let next;
	for (const [root, parts] of loose) {
		const branch = parts.map((i) => strokes[i]);
		const way = wayBack(branch);
		if (!way || way.away > SHARE * branch.reduce((sum, s) => sum + lengthOf(s), 0)) continue;
		if (!next || way.cost < next.way.cost) next = { root, way };
	}
	if (!next) break;
	added.push(stretch(next.way));
	parent[next.root] = find(core);
}

const pack = (s) => {
	const steps = (v) => v.map((n, i) => n - (i ? v[i - 1] : 0));
	const xs = steps(s.map((p) => Math.round((p.x / W) * Q))),
		ys = steps(s.map((p) => Math.round((p.y / H) * Q)));
	return [
		xs.flatMap((x, i) => [x, ys[i]]),
		s.map((p) => Math.round(p.w * 5)),
		s.map((p) => Math.round(p.a * 50)),
		0,
		steps(s.map((p) => p.d)),
		s[0].b
	];
};
const before = [j.strokes.length, j.dots.length];
j.strokes = [...j.strokes.filter((_, i) => onCell(i)), ...added.map(pack)];
j.dots = j.dots.filter((_, i) => onCell(strokes.length + i));
const has = ([x, y]) => j.dots.some((d) => d[0] === x && d[1] === y);
assert(j.terminals.every(has), 'an essay has lost its branch');
writeFileSync(FILE, JSON.stringify(j));
console.log(
	`strokes ${before[0]} -> ${j.strokes.length} (${added.length} grown back), dots ${before[1]} -> ${j.dots.length}`
);

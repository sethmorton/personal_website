// Picks what the homepage's night tree leaves out of the cell and writes it to `pruned` in
// src/lib/lab/trace.json. Cajal drew the cell flat, so its fibres cross and close into rings; a
// tree's fork and never meet again. Of every ring the stretch furthest from the soma goes, but
// never an essay's own branch. Run by scripts/build-cajal-trace.py after connect-trace.mjs.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { connect } from '../src/lib/lab/fibres.ts';
import { decode, flatten, SOMA } from '../src/lib/lab/ink.ts';
import { packStroke } from './pack-stroke.mjs';

const FILE = new URL('../src/lib/lab/trace.json', import.meta.url);
const TOUCH = 0.7; // plate px of slack between two fibres that touch
const NEAR = 1.5; // ...between a fibre and a limb's stipple
const GRAIN = 5; // ...and between specks of stipple, which read as one limb
const LIMB = 12; // specks: fewer are beads on a fibre
const SHORT = 9; // plate px: a stretch this short goes only from a ring that has no longer one
const SPUR = 18; // plate px: a side twig shorter than this is a thorn
const CELL = 12;

/** Limbs, which are stipple and have no centreline here: outlines on the plate (px). */
const LIMBS = [
	// The axon, which loops back from the trunk to the roots: upright it would stand on stilts.
	[
		440, 900, 440, 800, 552, 654, 583, 656, 616, 654, 634, 663, 641, 669, 656, 679, 683, 686, 724,
		699, 744, 710, 761, 718, 784, 739, 866, 813, 860, 900
	],
	// Those that cross between the two lowest ones.
	[566, 627, 596, 629, 596, 641, 570, 640],
	[598, 634, 640, 627, 665, 621, 690, 620, 700, 624, 662, 654, 645, 654, 615, 647, 600, 645],
	// The return strokes of the two stippled forks.
	[693, 602, 723, 598, 730, 608, 693, 611],
	[664, 582, 673, 582, 683, 594, 675, 594],
	// The outer half of the middle one, which would hang down from the crown.
	[752, 572, 795, 548, 811, 548, 859, 541, 859, 559, 821, 579, 800, 580, 760, 592]
];
const inside = ({ x, y }) =>
	LIMBS.some((edge) => {
		let odd = false;
		for (let i = 0; i < edge.length; i += 2) {
			const [ax, ay, bx, by] = [edge[i], edge[i + 1], edge.at(i - 2), edge.at(i - 1)];
			if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) odd = !odd;
		}
		return odd;
	});

const packed = JSON.parse(readFileSync(FILE, 'utf8'));
const t = decode(packed);
const flat = flatten(t);
const points = t.strokes.flatMap((s, stroke) =>
	s.w.map((w, i) => ({
		x: s.pts[2 * i] * t.W,
		y: s.pts[2 * i + 1] * t.H,
		w,
		a: s.a[i],
		d: s.d[i],
		b: s.b[i],
		stroke
	}))
);
const specks = t.dots.map(([x, y, r, , , d]) => ({ x: x * t.W, y: y * t.H, w: 2 * r, d }));
const at = Float32Array.from([...points, ...specks].flatMap((p) => [p.x, p.y]));
const onPath = new Set(connect(flat, at).paths.flatMap((path) => [...path]));

const gap = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const grid = (list) => {
	const cells = Map.groupBy(list, (p) => `${Math.floor(p.x / CELL)},${Math.floor(p.y / CELL)}`);
	return function* (p) {
		const cx = Math.floor(p.x / CELL),
			cy = Math.floor(p.y / CELL);
		for (let gx = cx - 1; gx <= cx + 1; gx++)
			for (let gy = cy - 1; gy <= cy + 1; gy++) yield* cells.get(`${gx},${gy}`) ?? [];
	};
};
const sets = (n) => {
	const up = Array.from({ length: n }, (_, i) => i);
	const find = (i) => {
		while (up[i] !== i) i = up[i] = up[up[i]];
		return i;
	};
	/** Joins two sets; false if they were one. */
	const join = (a, b) => {
		const [p, q] = [find(a), find(b)];
		up[p] = q;
		return p !== q;
	};
	return { find, join };
};

// The strokes, sampled each plate px; `of` is the point whose line to the next a sample is on.
const samples = points.flatMap((p, of) => {
	const q = points[of + 1]?.stroke === p.stroke ? points[of + 1] : p;
	const n = Math.max(1, Math.ceil(gap(p, q)));
	const mix = (k, m) => p[k] + ((q[k] - p[k]) * m) / n;
	return Array.from({ length: n }, (_, m) => {
		return {
			...p,
			of,
			x: mix('x', m),
			y: mix('y', m),
			w: mix('w', m),
			a: mix('a', m),
			d: mix('d', m)
		};
	});
});
samples.forEach((p, i) => (p.i = i));

// Places: samples that touch are one, and so is all of a limb's stipple.
const kept = specks.map((p, i) => ({ ...p, i })).filter((p) => !inside(p));
const grains = sets(specks.length);
const nearSpecks = grid(kept);
for (const p of kept)
	for (const q of nearSpecks(p)) if (gap(p, q) <= (p.w + q.w) / 2 + GRAIN) grains.join(p.i, q.i);
const limbSize = Map.groupBy(kept, (p) => grains.find(p.i));
const isLimb = (p) => limbSize.get(grains.find(p.i)).length >= LIMB;

const places = sets(samples.length + specks.length);
const limbAt = (p) => samples.length + grains.find(p.i);
const drawn = samples.filter((p) => !inside(p));
const nearSamples = grid(drawn);
for (const p of drawn) {
	for (const q of nearSamples(p))
		if (p.stroke !== q.stroke && gap(p, q) <= (p.w + q.w) / 2 + TOUCH) places.join(p.i, q.i);
	for (const q of nearSpecks(p))
		if (isLimb(q) && gap(p, q) <= (p.w + q.w) / 2 + NEAR) places.join(p.i, limbAt(q));
}

// Stretches: runs of samples from one fork or tip to the next.
const links = new Map(); // place -> [{ to, a }], `a` the sample the link starts at
const add = (from, to, a) => links.set(from, [...(links.get(from) ?? []), { to, a }]);
drawn.forEach((p, n) => {
	const q = drawn[n + 1];
	if (!q || q.i !== p.i + 1 || q.stroke !== p.stroke) return;
	const [a, b] = [places.find(p.i), places.find(q.i)];
	if (a === b) return;
	add(a, b, p.i);
	add(b, a, p.i);
});
const limbs = new Set(kept.filter(isLimb).map((p) => places.find(limbAt(p))));
const isFork = (place) => links.get(place).length !== 2 || limbs.has(place);
const seen = new Set();
const stretches = [];
const walk = (from, link) => {
	const run = [];
	let place = from;
	for (let next = link; next && !seen.has(next.a); ) {
		seen.add(next.a);
		run.push(next.a);
		place = next.to;
		next = isFork(place) ? undefined : links.get(place).find((l) => !seen.has(l.a));
	}
	const path = run.filter((i) => onPath.has(samples[i].of)).length > run.length / 2;
	const far = Math.max(...run.map((i) => samples[i].d));
	stretches.push({ from, to: place, run, path, rank: path ? -2 : run.length <= SHORT ? -1 : far });
};
for (const onlyForks of [true, false])
	for (const [place, out] of links)
		if (isFork(place) || !onlyForks) for (const l of out) if (!seen.has(l.a)) walk(place, l);

// Outwards from the soma, a stretch that would close a ring is left out.
const tree = sets(samples.length + specks.length);
const out = new Set();
let rings = 0;
const grown = new Set();
for (const stretch of stretches.sort((a, b) => a.rank - b.rank)) {
	const { from, to, run, path } = stretch;
	if (tree.join(from, to)) {
		for (const i of run) for (const j of [i, i + 1]) tree.join(places.find(j), from);
		grown.add(stretch);
		continue;
	}
	assert(!path, `an essay's branch closes a ring`);
	rings++;
	for (const i of run) out.add(i);
}

// Follow each free tip back to its fork. In the crown the plate's top edge faces
// the sky. A twig should rise from its fork and stop where it turns back down.
const ends = new Map(); // place -> the stretches there
for (const s of grown)
	for (const place of [s.from, s.to]) ends.set(place, (ends.get(place) ?? new Set()).add(s));
for (let trimmed = true; trimmed; ) {
	trimmed = false;
	for (const [tip, at] of ends) {
		if (at.size !== 1 || limbs.has(tip)) continue;
		const twig = [],
			run = []; // sample indices, tip first
		let place = tip,
			[next] = at;
		while (next) {
			twig.push(next);
			if (next.from === place) run.push(...next.run);
			else for (let i = next.run.length - 1; i >= 0; i--) run.push(next.run[i]);
			place = next.from === place ? next.to : next.from;
			const on = [...ends.get(place)].filter((s) => s !== next);
			next = on.length === 1 && !limbs.has(place) ? on[0] : undefined;
		}
		if ((ends.get(place).size === 1 && !limbs.has(place)) || twig.some((s) => s.path)) continue;
		if (run.length >= SPUR && samples[run[0]].x < SOMA[0]) continue; // the roots
		const fork = samples[run.at(-1)];
		let peak = 0,
			low = fork.y;
		for (let i = 0; i < run.length; i++) {
			const y = samples[run[i]].y;
			if (y < samples[run[peak]].y) peak = i;
			low = Math.max(low, y);
		}
		const rise = fork.y - samples[run[peak]].y;
		if (run.length - peak >= SPUR && rise > run.length / 6 && low - fork.y < 5) {
			for (let i = 0; i < peak; i++) out.add(run[i]);
			continue;
		}
		trimmed = true;
		for (const i of run) out.add(i);
		for (const s of twig) for (const p of [s.from, s.to]) ends.get(p).delete(s);
	}
}
const core = kept.reduce((a, p) => {
	const from = (q) => Math.hypot(q.x - SOMA[0], q.y - SOMA[1]);
	return from(p) < from(a) ? p : a;
});
const trunk = tree.find(places.find(limbAt(core)));
const grownLength = (pick) => [...grown].filter(pick).reduce((sum, s) => sum + s.run.length, 0);
const alive = new Set([...limbs].filter((place) => tree.find(place) === trunk)); // places the tree gets to
for (const { from, run } of grown) {
	if (tree.find(from) !== trunk) continue;
	for (const i of run) if (!out.has(i)) for (const j of [i, i + 1]) alive.add(places.find(j));
}
// A discarded stroke can still touch a limb. Don't leave its end in the stipple.
const shows = (p) => !inside(p) && !out.has(p.i) && alive.has(places.find(p.i));

// Each stroke is cut where it stops being in the tree, so that every piece is or is not.
const strokes = [],
	strokeShows = [],
	inked = [];
for (const [n, line] of Map.groupBy(samples, (p) => p.stroke)) {
	const marks = line.map(shows);
	marks[marks.length - 1] = marks.at(-2); // the last sample is the end of the line before it
	const cuts = marks.flatMap((m, i) => (i && m !== marks[i - 1] ? [i] : []));
	const bounds = [0, ...cuts, line.length - 1];
	bounds.slice(1).forEach((to, k) => {
		const isPoint = (p, i) => i === 0 || p.of !== line[bounds[k] + i - 1].of;
		const part = line.slice(bounds[k], to + 1);
		const corners = part.filter((p, i) => isPoint(p, i) || i === part.length - 1);
		strokes.push(cuts.length ? packStroke(corners, packed) : packed.strokes[n]);
		const keep =
			marks[bounds[k]] && part.some((p) => !limbs.has(places.find(p.i)) || onPath.has(p.of));
		strokeShows.push(keep);
		if (keep) inked.push(...part);
	});
}
const visible = grid(inked);
const speckShows = specks.map((p, i) => {
	if (flat.term[i] >= 0) return true;
	if (inside(p)) return false;
	// A bead can be close enough to join a limb yet sit on a twig we cut.
	// Keep it only on surviving ink or among the limb's own grains.
	for (const q of visible(p)) if (gap(p, q) <= (p.w + q.w) / 2) return true;
	if (!isLimb({ i }) || tree.find(places.find(limbAt({ i }))) !== trunk) return false;
	let neighbors = 0;
	for (const q of nearSpecks(p))
		if (q.i !== i && gap(p, q) < GRAIN && ++neighbors === 2) return true;
	return false;
});

const runs = [0];
let state = true;
for (const s of [...strokeShows, ...speckShows]) {
	if (s !== state) runs.push(0);
	state = s;
	runs[runs.length - 1]++;
}
const lost = samples.filter((p) => onPath.has(p.of) && onPath.has(p.of + 1) && !shows(p));
const cut = grownLength((s) => tree.find(s.from) !== trunk);
assert.equal(cut, 0, `${cut} px of branches are cut off from the trunk`);
assert.equal(lost.length, 0, `an essay's branch is cut for ${lost.length} px`);
for (const i of onPath)
	if (i >= points.length) assert(speckShows[i - points.length], `an essay's branch lost a dot`);
writeFileSync(FILE, JSON.stringify({ ...packed, strokes, pruned: runs }));
console.log(`the tree leaves out ${rings} rings, ${strokeShows.filter((s) => !s).length} strokes`);

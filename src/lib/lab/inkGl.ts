// Draws the homepage ink (WebGL 2): a textured plate or instanced curves and beads, with
// growth, sway and signals. Also draws the phone's branch strip and the travelling nerve.

import { isNight } from './daylight';
import { terminals, type Flat } from './ink';
import {
	COBALT,
	DAY_BEAT,
	DAY_INK,
	drainFront,
	NIGHT_BEAT,
	SIGNALS,
	WAVES,
	waveStrength,
	type Wave
} from './inkSignal';
import { PLATE_VERTEX, PLATE_FRAGMENT, SOAK, realPlateGpu } from './inkPlate';

/** In no group: neither signals, learned thickness nor leaving out a branch touch it. */
export const APART = 64;
/** The canvas and the drawing on it. */
export type Sheet = {
	w: number;
	h: number;
	dpr: number;
	/** Css px per plate px. */
	k: number;
	/** Where the drawing's origin is on the canvas (css px). */
	x: number;
	y: number;
	/** Ink fades into the paper over this many px at the top and bottom. */
	feather: number;
	/** The five essay dots are drawn (the phone masthead leaves them to the list below it). */
	dots: boolean;
	/** Thickness of fibres leading to each essay, and of the others. */
	boost: number[];
	paper: number[];
	pal: number[][];
	/** Light ink on dark paper: signals, new growth and the soma glow `gold`. */
	night: boolean;
	gold: number[];
	realPlate?: { dMax: number; k: number; soma: [number, number] };
};
/** The slow current: how strong, its own clock (ms), and the pointer's ripple in it. */
export type Current = { gain: number; t: number; x: number; y: number; stir: number };
export type Moment = {
	/** Clock of the growth (ms): `Births` later than this have not happened. */
	age: number;
	current: Current;
	waves: Wave[];
	now: number;
	/** The essay whose branch is left out, or -1. */
	gone: number;
	/** How much of the fibres' and beads' width is left. */
	full: number;
	/** The pointer's plucks at the plate: x, y and the drag there, css px. */
	plucks?: number[];
	/** The margin nerve's line: its width, two colours and how far it has turned to them. */
	line?: { width: number; pale: number[]; ink: number[]; tint: number };
};

/** When a tip reaches each stroke point and each dot, ms, and when everything has settled. */
export type Births = { pts: Float32Array; dots: Float32Array; end: number };
/** Drawn long ago: the age to give a drawing that is not growing. */
export const GROWN = 1e7;
export const SWELL = 480; // ms from a hairline at the tip to the fibre's full width
export const BUD = 260; // ms a dot takes to fill
export const BLOOM = 420; // ...and an essay's dot
const WANDER = 5; // plate px a tip strays from its path before it settles
const COOL = 420; // ms in which new growth stops glowing at night
const SPAN = 120; // ms by which one curve piece's ends may differ

const STEPS = 6; // straight steps per curve piece (even: one ends at its middle)
/** Pointer ripple, css px and ms: rings of `amp` push out at `speed` within `reach`, dying over `fade`. */
export const RIPPLE = { amp: 3, reach: 120, wave: 14, speed: 0.08, fade: 1200 };
// Ambient current: transverse waves [wavelength plate px, period ms, heading deg, amplitude
// plate px]. Their sum is divergence-free, so neighbouring fibres swirl together, never apart.
const EDDIES = [
	[420, 11000, 20, 1.7],
	[560, 15000, 145, 1.4],
	[330, 8500, 260, 0.9]
];
// The breeze on top of it: waves [wavelength plate px, period ms, amplitude plate px] so long that
// the whole crown leans together. They pass from left to right, the first as the wind does
// through the grass (grass.ts).
const BREEZE = [
	[1100, 7850, 5],
	[1500, 5300, 2.4]
];
const CALM = 0.4; // css px per plate px below which a small drawing moves no less
const FOOTING = 40; // css px above the tree's roots over which its limbs come free of the ground
const f = (v: number) => v.toFixed(6);
const eddies = EDDIES.map(([wl, , deg, amp], i) => {
	const r = (deg * Math.PI) / 180,
		kk = (2 * Math.PI) / wl;
	return `o += ${f(amp)} * sin(dot(vec2(${f(kk * Math.cos(r))}, ${f(kk * Math.sin(r))}), p / k) - uPhase[${i}]) * vec2(${f(-Math.sin(r))}, ${f(Math.cos(r))});`;
}).join('\n\t');
// Limbs in wind go round long flat ovals rather than to and fro on a line.
const breeze = BREEZE.map(
	([wl, , amp], i) =>
		`a = uBreeze[${i}] - ${f((2 * Math.PI) / wl)} * p.x / k; o += ${f(amp)} * vec2(sin(a), .3 * cos(a));`
).join('\n\t');

const FRAME = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uSize, uAt;
uniform float uDpr;
uniform vec3 uPaper;
`;
const VERTEX = `${FRAME}${COBALT}${SIGNALS}
uniform float uK, uGain, uRing, uAge, uFull, uBoost[6];
uniform vec2 uBreeze;
uniform vec3 uPhase, uStir, uPal[17], uGold;
uniform bool uNight;
uniform int uHide;
out vec3 vColor;
${DAY_INK}
vec4 place(vec2 q) { return vec4(q.x / uSize.x * 2. - 1., 1. - q.y / uSize.y * 2., 0., 1.); }
// Where a point is: a tip strays before it settles, then the current has it.
vec2 stray(vec2 p, float birth) {
	float q = 1. - clamp((uAge - birth) / ${f(SWELL)}, 0., 1.);
	if (q == 0.) return p;
	return p + q * q * ${f(WANDER)} * uK * vec2(sin(p.y / (24. * uK) + uAge / 170.), sin(p.x / (29. * uK) - uAge / 210.));
}
vec2 sway(vec2 p, float w) {
	if (w * uGain == 0.) return p;
	vec2 o = vec2(0);
	float k = max(uK, ${f(CALM)}), a;
	${eddies}
	${breeze}
	o *= k;
	vec2 r = p - uStir.xy;
	float l = max(length(r), 1e-3);
	o += r / l * ${f(RIPPLE.amp)} * uStir.z * exp(-l * l / ${f(RIPPLE.reach ** 2)}) * sin(l / ${f(RIPPLE.wave)} - uRing);
	return p + w * uGain * o;
}
vec3 ink(float a) {
	float x = clamp(a, 0., 1.) * 16.;
	int i = min(int(x), 15);
	return mix(uPal[i], uPal[i + 1], x - float(i));
}
// At night what is lifted, what is new and the soma turn gold.
vec3 glow(vec3 c, float q, float birth, float d) {
	if (!uNight) return mix(c, COBALT, .45 * q);
	float young = exp(-max(uAge - birth, 0.) / ${f(COOL)}), heart = .8 * clamp((90. - d) / 50., 0., 1.);
	return mix(c, uGold, max(max(min(q * 1.3, 1.), young), heart));
}
float easeOut(float u) { return 1. - (1. - u) * (1. - u); }
const vec4 NOWHERE = vec4(2, 2, 0, 1);
`;
const FRAGMENT = `${FRAME}
uniform float uFeather;
out vec4 color;
float feather() {
	if (uFeather == 0.) return 1.;
	float y = uSize.y - gl_FragCoord.y / uDpr;
	return clamp(min(y, uSize.y - y) / uFeather, 0., 1.);
}
`;
/**
 * A curve piece: from the midpoint before its point to the midpoint after it, so a stroke is
 * one smooth ribbon, with round caps where it ends and at a growing tip. Sub-pixel strands keep
 * their ink mass (width × ink) but never go below 0.7px. The margin nerve's line is pieces too,
 * inked where their ink is 1.
 */
const PIECE_V = `${VERTEX}
uniform bool uLine, uFixed;
vec2 bend(vec2 p, float birth, float weight) { return uFixed ? p : sway(stray(p, birth), weight); }
uniform float uWidth, uTint;
uniform vec3 uPale, uInked;
layout(location=0) in vec4 aA; // points before and at
layout(location=1) in vec4 aB; // point after, widths at both ends
layout(location=2) in vec4 aC; // ink and distance at both ends
layout(location=3) in vec4 aD; // sway of the three points, group mask
layout(location=4) in vec3 aE; // when a tip reaches each of them
layout(location=5) in vec2 aF; // width and ink in the middle, at its point
out vec2 vAt;
out float vHalf;
float along(float a, float b, float c, float t) { // rounded at the middle
	float u = 2. * t - 1.;
	return mix(b, u < 0. ? a : c, u * u);
}
void main() {
	int mask = int(aD.w), col = gl_VertexID >> 1;
	float e0 = (aE.x + aE.y) / 2., e1 = (aE.y + aE.z) / 2., from = min(e0, e1), to = max(e0, e1);
	if (mask == uHide || from >= uAge || to > uAge + ${f(SPAN)}) { gl_Position = NOWHERE; return; }
	float side = float(gl_VertexID & 1) * 2. - 1.;
	float t = clamp(float(col - 1) / ${f(STEPS)}, 0., 1.);
	// The piece a tip is on is drawn only as far as the tip, from the end it came from.
	float done = to > uAge ? (uAge - from) / (to - from) : 1.;
	t = e0 <= e1 ? t * done : 1. - (1. - t) * done;
	vec2 p0 = bend(aA.xy, aE.x, aD.x), p1 = bend(aA.zw, aE.y, aD.y), p2 = bend(aB.xy, aE.z, aD.z);
	vec2 a = (p0 + p1) / 2., c = (p1 + p2) / 2.;
	vec2 p = mix(mix(a, p1, t), mix(p1, c, t), t);
	// By day the pen line to the dot is a string held at both ends.
	if (uFixed) p.y += uGain * uK * sin(3.14159 * (float(gl_InstanceID & 63) + t - .5) / 63.) * thrown(mix(aC.z, aC.w, t), mask).x;
	vec2 dir = mix(p1 - a, c - p1, t);
	if (dot(dir, dir) < 1e-6) dir = c - a;
	dir = dot(dir, dir) < 1e-9 ? vec2(1, 0) : normalize(dir);
	float g = 1.;
	for (int i = 0; i < 6; i++) if ((mask >> i & 1) == 1) g = max(g, uBoost[i]);
	float q = lift(mix(aC.z, aC.w, t), mask);
	float w = along(aB.z, aF.x, aB.w, t) * uK * g;
	// A pen line swells as the plate it runs on from does, from nothing where they meet.
	float soak = uFixed ? ${f(SOAK)} * uK * q * min(1., float(gl_InstanceID & 63) / 10.) : 0.;
	w = uFixed ? w + 2. * soak : w * (1. + 1.2 * q) + .9 * q;
	float i = min(1., along(aC.x, aF.y, aC.y, t) * (.6 + .4 * g));
	i += (1. - i) * .85 * q;
	// At night even the faint ends where two twigs meet must show against the sky.
	float lw = max(w, uNight ? .95 : .7);
	vColor = !uNight && uFixed ? charge(q)
		: glow(ink(clamp(i * w / lw, uNight ? .5 : 0., 1.)), q, to, mix(aC.z, aC.w, t));
	lw *= uFull * (.22 + .78 * easeOut(clamp((uAge - to) / ${f(SWELL)}, 0., 1.)));
	if (uLine) {
		vColor = mix(uPal[16], aC.x > .5 ? uInked : uPale, uTint);
		lw = uWidth;
	}
	vHalf = lw * uDpr / 2.;
	float pad = vHalf + 1.;
	bool tip = done < 1.;
	float cap = col == 0 && (aA.xy == aA.zw || tip && e0 > e1) ? -pad
		: col == ${STEPS + 2} && (aA.zw == aB.xy || tip && e0 <= e1) ? pad : 0.;
	vAt = vec2(cap, side * pad);
	gl_Position = place(uAt + p + (dir * cap + vec2(-dir.y, dir.x) * side * pad) / uDpr);
}`;
const PIECE_F = `${FRAGMENT}
in vec3 vColor;
uniform bool uClear;
in float vHalf;
in vec2 vAt;
void main() {
	float c = min(min(vHalf + .5 - length(vAt), 2. * vHalf), 1.);
	if (c <= 0.) discard;
	c *= feather();
	color = uClear ? vec4(vColor, 1) * c : vec4(mix(uPaper, vColor, c), 1);
}`;
const DOT_V = `${VERTEX}
uniform bool uDots;
layout(location=0) in vec4 aA; // centre, radius, ink
layout(location=1) in vec4 aB; // distance, sway, group mask, is an essay's dot
layout(location=2) in float aC; // when a tip reaches it
out vec2 vAt;
out float vR;
void main() {
	int mask = int(aB.z);
	bool essay = aB.w > 0.;
	if (mask == uHide || aC >= uAge || (essay && !uDots)) { gl_Position = NOWHERE; return; }
	float q = lift(aB.x, mask);
	float bud = clamp((uAge - aC) / (essay ? ${f(BLOOM)} : ${f(BUD)}), 0., 1.);
	vR = aA.z * uK * uFull * (1. + (essay && !uNight ? .2 : .5) * q) * easeOut(bud) * uDpr;
	if (essay) vR *= 1. + .02 * thrown(aB.x, mask).y; // the drop gulps
	vColor = essay ? (uNight ? uGold : charge(q))
		: glow(ink(aA.w + (1. - aA.w) * q), q, aC, aB.x);
	vAt = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * (vR + 1.);
	vec2 p = essay ? aA.xy : sway(stray(aA.xy, aC), aB.y);
	gl_Position = place(uAt + p + vAt / uDpr);
}`;
const DOT_F = `${FRAGMENT}
in vec3 vColor;
in float vR;
in vec2 vAt;
void main() {
	// A linear edge covers a twelfth of a px² (over pi) more than the disc: taken off its radius.
	float r2 = vR * vR;
	float c = min(min(sqrt(max(r2 - .0833, 0.)) + .5 - length(vAt), 3.1416 * r2), 1.);
	if (c <= 0.) discard;
	color = vec4(vColor, 1) * c * feather();
}`;
/** A soft halo of bare paper under a line of text: five growing boxes at low alpha. */
const HALO_V = `${FRAME}
layout(location=0) in vec4 aA; // x, y, w, h
out vec2 vAt;
flat out vec2 vBox;
void main() {
	vBox = aA.zw / 2.;
	vAt = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * (vBox + 16.);
	vec2 q = uAt + aA.xy + vBox + vAt;
	gl_Position = vec4(q.x / uSize.x * 2. - 1., 1. - q.y / uSize.y * 2., 0., 1.);
}`;
const HALO_F = `${FRAME}
in vec2 vAt;
flat in vec2 vBox;
out vec4 color;
void main() {
	float clear = 1.;
	for (float e = 0.; e < 5.; e++) {
		vec2 c = clamp((vBox + vec2(2. + e * 3., e * 2.) - abs(vAt)) * uDpr + .5, 0., 1.);
		clear *= 1. - .4 * c.x * c.y;
	}
	color = vec4(uPaper, 1) * (1. - clear);
}`;
/** The floats of each attribute of an instance. */
const PIECE = [4, 4, 4, 4, 3, 2];
const DOT = [4, 4, 1];
const HALO = [4];
const sum = (sizes: number[]) => sizes.reduce((a, b) => a + b);

/** A batch of curve pieces and beads. */
export type Ink = { pieces: Float32Array; dots: Float32Array };
export const inkBatch = (pieces: number, dots: number): Ink => ({
	pieces: new Float32Array(pieces * sum(PIECE)),
	dots: new Float32Array(dots * sum(DOT))
});

/** Every stroke point and bead of a drawing: where (css px), how freely it sways, when it grew. */
export type Laid = {
	xy: Float32Array;
	dotXY: Float32Array;
	sway?: Float32Array;
	dotSway?: Float32Array;
	births?: Births;
};

/** The drawing's points as instances: which ones, and their values eased along each stroke. */
export function inkPoints(m: Flat) {
	const n = m.w.length;
	const w = new Float32Array(n),
		a = new Float32Array(n),
		prev = new Uint32Array(n),
		next = new Uint32Array(n);
	const mask = (b: number) => terminals(b).reduce((bits, i) => bits | (1 << i), 0);
	const core = m.d.indexOf(m.d.reduce((a, d) => Math.min(a, d))); // a point on the cell body
	for (let s = 0; s + 1 < m.start.length; s++)
		for (let i = m.start[s], end = m.start[s + 1] - 1, from = i; i <= end; i++) {
			const p = (prev[i] = Math.max(i - 1, from)),
				q = (next[i] = Math.min(i + 1, end));
			w[i] = (m.w[p] + 2 * m.w[i] + m.w[q]) / 4;
			// The tracer's per-point ink steps otherwise show as bands at full resolution.
			a[i] = p === i || q === i ? m.a[i] : (m.a[p] + 2 * m.a[i] + m.a[q]) / 4;
		}
	return {
		/** Every point that draws a piece (not a stroke's only one), and every bead. */
		at: Uint32Array.from(m.w.keys()).filter((i) => prev[i] !== next[i]),
		beads: Uint32Array.from(m.term.keys()),
		/** Point i's neighbours on its stroke, which its piece runs between. */
		near: (i: number) => [prev[i], next[i]],
		/** Writes points `at` and beads `beads`, laid out as in `laid`, into `out`. */
		fill(out: Ink, at: ArrayLike<number>, beads: ArrayLike<number>, laid: Laid) {
			const { xy, dotXY, sway, dotSway, births } = laid;
			// The tree's roots are in the ground and keep still.
			const ground = isNight() ? xy[2 * core + 1] : Infinity;
			const free = (y: number) => Math.min(1, Math.max(0, (ground - y) / FOOTING));
			const o = out.pieces;
			for (let n = 0, c = 0; n < at.length; n++) {
				const i = at[n],
					p = prev[i],
					q = next[i];
				for (const j of [p, i, q]) {
					o[c++] = xy[2 * j];
					o[c++] = xy[2 * j + 1];
				}
				o[c++] = (w[p] + w[i]) / 2;
				o[c++] = (w[i] + w[q]) / 2;
				o[c++] = (a[p] + a[i]) / 2;
				o[c++] = (a[i] + a[q]) / 2;
				o[c++] = (m.d[p] + m.d[i]) / 2;
				o[c++] = (m.d[i] + m.d[q]) / 2;
				for (const j of [p, i, q]) o[c++] = sway ? sway[j] * free(xy[2 * j + 1]) : 0;
				o[c++] = mask(m.b[i]);
				for (const j of [p, i, q]) o[c++] = births ? births.pts[j] : 0;
				o[c++] = w[i];
				o[c++] = a[i];
			}
			const b = out.dots;
			for (let n = 0, c = 0; n < beads.length; n++) {
				const j = beads[n];
				b[c++] = dotXY[2 * j];
				b[c++] = dotXY[2 * j + 1];
				b[c++] = m.dots[7 * j + 2];
				b[c++] = m.dots[7 * j + 3];
				b[c++] = m.dots[7 * j + 5];
				b[c++] = dotSway ? dotSway[j] * free(dotXY[2 * j + 1]) : 0;
				b[c++] = mask(m.dots[7 * j + 6]);
				b[c++] = m.term[j] < 0 ? 0 : 1;
				b[c++] = births ? births.dots[j] : 0;
			}
			return out;
		}
	};
}
export type InkPoints = ReturnType<typeof inkPoints>;

type Batch = 'plate' | 'approach' | 'spines' | 'line';
type Program = { p: WebGLProgram; u: (name: string) => WebGLUniformLocation | null };

/**
 * A renderer on `canvas`, or undefined without WebGL 2. It paints on the paper's colour, or
 * `clear` leaves the canvas transparent; pieces then cover each other in the order given.
 */
export function inkRenderer(canvas: HTMLCanvasElement, clear: boolean) {
	const gl = canvas.getContext('webgl2', { antialias: false, alpha: clear });
	if (!gl) return;
	const held = new Map<string, Float32Array>(); // re-sent if the browser drops the context
	const plateGpu = realPlateGpu(gl);
	let meshProgram: Program | null | undefined;
	let programs: Record<'piece' | 'dot' | 'halo', Program>;
	let arrays: Map<string, { vao: WebGLVertexArrayObject; buffer: WebGLBuffer; n: number }>;
	function program(vertex: string, fragment: string): Program {
		const p = gl!.createProgram()!;
		for (const [type, source] of [
			[gl!.VERTEX_SHADER, vertex],
			[gl!.FRAGMENT_SHADER, fragment]
		] as const) {
			const s = gl!.createShader(type)!;
			gl!.shaderSource(s, source);
			gl!.compileShader(s);
			gl!.attachShader(p, s);
			gl!.deleteShader(s);
		}
		gl!.linkProgram(p);
		const at = new Map<string, WebGLUniformLocation | null>();
		return {
			p,
			u: (name: string) => {
				if (!at.has(name)) at.set(name, gl!.getUniformLocation(p, name));
				return at.get(name)!;
			}
		};
	}
	const linkMesh = () => {
		const mesh = program(VERTEX + PLATE_VERTEX, FRAGMENT + SIGNALS + PLATE_FRAGMENT);
		if (gl.getProgramParameter(mesh.p, gl.LINK_STATUS)) return mesh;
		gl.deleteProgram(mesh.p);
		return null;
	};
	const setup = () => {
		programs = {
			piece: program(PIECE_V, PIECE_F),
			dot: program(DOT_V, DOT_F),
			halo: program(HALO_V, HALO_F)
		};
		arrays = new Map();
		for (const [name, data] of held) send(name, data);
		if (meshProgram !== undefined) meshProgram = linkMesh();
		plateGpu.restore(!!meshProgram);
	};
	/** Uploads instances under `name`. */
	const send = (name: string, data: Float32Array) => {
		held.set(name, data);
		const sizes = name === 'halo' ? HALO : name.endsWith(' dots') ? DOT : PIECE;
		const stride = sum(sizes);
		let a = arrays.get(name);
		if (!a) {
			a = { vao: gl.createVertexArray()!, buffer: gl.createBuffer()!, n: 0 };
			arrays.set(name, a);
			gl.bindVertexArray(a.vao);
			gl.bindBuffer(gl.ARRAY_BUFFER, a.buffer);
			let offset = 0;
			sizes.forEach((size, i) => {
				gl.enableVertexAttribArray(i);
				gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride * 4, offset * 4);
				gl.vertexAttribDivisor(i, 1);
				offset += size;
			});
			gl.bindVertexArray(null);
		}
		a.n = data.length / stride;
		gl.bindBuffer(gl.ARRAY_BUFFER, a.buffer);
		gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
	};
	const instances = (name: string, vertices: number) => {
		const a = arrays.get(name);
		if (!a?.n) return;
		gl.bindVertexArray(a.vao);
		gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, vertices, a.n);
	};
	const tau = 2 * Math.PI;
	canvas.addEventListener('webglcontextlost', (e) => e.preventDefault()); // asks for it back
	canvas.addEventListener('webglcontextrestored', setup);
	setup();
	return {
		get hasRealPlate() {
			return !!meshProgram && plateGpu.ready;
		},
		realPlateTextures(ink: HTMLImageElement, meta: HTMLImageElement) {
			const lost = gl.isContextLost();
			if (meshProgram === undefined) meshProgram = lost ? null : linkMesh();
			if (meshProgram || lost) plateGpu.textures(ink, meta);
		},
		realPlateMesh: plateGpu.mesh,
		ink(name: Batch, ink: Ink) {
			send(name + ' pieces', ink.pieces);
			send(name + ' dots', ink.dots);
		},
		/** Text boxes [x, y, w, h] to keep clear of ink. */
		halo: (boxes: number[][]) => send('halo', Float32Array.from(boxes.flat())),
		draw(s: Sheet, { age, current, waves, now, gone, full, plucks, line }: Moment) {
			const W = Math.round(s.w * s.dpr),
				H = Math.round(s.h * s.dpr);
			if (canvas.width !== W || canvas.height !== H) {
				canvas.width = W;
				canvas.height = H;
			}
			gl.viewport(0, 0, W, H);
			if (clear) gl.clearColor(0, 0, 0, 0);
			else gl.clearColor(s.paper[0], s.paper[1], s.paper[2], 1);
			gl.clear(gl.COLOR_BUFFER_BIT);
			gl.enable(gl.BLEND);
			gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
			const latest = waves.slice(-WAVES);
			const front = latest.flatMap((wv) => [
				wv.v * (now - wv.t0),
				wv.v,
				waveStrength(wv, now, !s.night),
				wv.inward ? wv.D : -wv.D
			]);
			const pal = Float32Array.from(s.pal.flat(), (v) => v / 255);
			const phase = ([, period]: number[]) => ((current.t % period) / period) * tau;
			const eddyPhase = EDDIES.map(phase),
				breezePhase = BREEZE.map(phase);
			const masks = latest.map((wv) => wv.mask);
			const kicks = latest.map((wv) =>
				s.night ? 0 : (wv.kick ?? 0) * waveStrength(wv, now, true)
			);
			const off = s.night ? undefined : latest.map((wv) => (wv.hover ? drainFront(wv, now) : -1));
			const mesh = !clear && !s.night && plateGpu.ready && full > 0 && meshProgram;
			const real = s.realPlate;
			const begin = ({ p, u }: Program, ink = true) => {
				gl.useProgram(p);
				gl.uniform2f(u('uSize'), s.w, s.h);
				gl.uniform2f(u('uAt'), s.x, s.y);
				gl.uniform1f(u('uDpr'), s.dpr);
				gl.uniform3fv(u('uPaper'), s.paper);
				if (!ink) return u;
				gl.uniform1f(u('uK'), mesh ? (real?.k ?? s.k) : s.k);
				gl.uniform1f(u('uAge'), age);
				gl.uniform1f(u('uFull'), full);
				gl.uniform3fv(u('uPal'), pal);
				gl.uniform3fv(u('uGold'), s.gold);
				gl.uniform1i(u('uNight'), s.night ? 1 : 0);
				gl.uniform1fv(u('uBoost'), s.boost);
				gl.uniform1f(u('uGain'), current.gain);
				gl.uniform3fv(u('uPhase'), eddyPhase);
				gl.uniform2fv(u('uBreeze'), breezePhase);
				gl.uniform3f(u('uStir'), current.x, current.y, mesh ? 0 : current.stir);
				gl.uniform1f(u('uRing'), ((RIPPLE.speed * current.t) / RIPPLE.wave) % tau);
				gl.uniform4fv(u('uBeat'), s.night ? NIGHT_BEAT : DAY_BEAT);
				gl.uniform1i(u('uWaves'), latest.length);
				if (latest.length) {
					gl.uniform4fv(u('uWave'), front);
					gl.uniform1iv(u('uMask'), masks);
					if (off) gl.uniform1fv(u('uOff'), off);
					gl.uniform1fv(u('uKick'), kicks);
				}
				gl.uniform1f(u('uFeather'), s.feather);
				gl.uniform1i(u('uHide'), gone < 0 ? 0 : 1 << gone);
				return u;
			};
			if (mesh) {
				const u = begin(mesh);
				gl.uniform1i(u('uInkTex'), 0);
				gl.uniform1i(u('uMetaTex'), 1);
				gl.uniform1f(u('uDMax'), real?.dMax ?? plateGpu.dMax);
				if (real) gl.uniform2fv(u('uSoma'), real.soma);
				const pulls = plucks ?? [];
				gl.uniform1i(u('uPlucks'), pulls.length / 4);
				if (pulls.length) gl.uniform4fv(u('uPluck'), pulls);
				gl.blendEquation(gl.FUNC_ADD);
				plateGpu.draw();
			}
			for (const kind of ['piece', 'dot'] as const) {
				const u = begin(programs[kind]);
				if (kind === 'dot') {
					gl.uniform1i(u('uDots'), s.dots ? 1 : 0);
					// Solid beads: the fibres running into them must not show through as stripes.
					gl.blendEquation(gl.FUNC_ADD);
				} else {
					// Where fibres cross, the darker shows, or the lighter at night.
					gl.blendEquation(clear ? gl.FUNC_ADD : s.night ? gl.MAX : gl.MIN);
					gl.uniform1i(u('uClear'), clear ? 1 : 0);
					if (line) {
						gl.uniform1f(u('uWidth'), line.width);
						gl.uniform1f(u('uTint'), line.tint);
						gl.uniform3fv(u('uPale'), line.pale);
						gl.uniform3fv(u('uInked'), line.ink);
					}
				}
				for (const batch of [mesh ? 'approach' : 'plate', 'spines', 'line']) {
					if (batch === 'line' ? !line || kind === 'dot' : full <= 0) continue;
					if (kind === 'piece') {
						gl.uniform1i(u('uLine'), batch === 'line' ? 1 : 0);
						gl.uniform1i(u('uFixed'), batch === 'approach' ? 1 : 0);
						instances(batch + ' pieces', 2 * (STEPS + 3));
					} else instances(batch + ' dots', 4);
				}
			}
			begin(programs.halo, false);
			gl.blendEquation(gl.FUNC_ADD);
			instances('halo', 4);
			gl.bindVertexArray(null);
		}
	};
}
export type InkRenderer = NonNullable<ReturnType<typeof inkRenderer>>;

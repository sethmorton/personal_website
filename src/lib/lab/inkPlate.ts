// Cajal's cleaned ink, fitted from plate pixels onto the page without retracing the pen marks.
import plateData from './cajalPlate.json';
import { dotsBeside, PHONE_CROP } from './fit';
import type { Ink } from './inkGl';
import { DAY_INK } from './inkSignal';

const {
	W,
	H,
	soma: [cx, cy],
	dMax,
	rimDeg,
	rimR,
	tips
} = plateData;
type Point = [number, number];
type PolarFit = {
	fit: (x: number, y: number, out?: Point) => Point;
	k: number;
	soma: Point;
	turn: number;
};
export type PlateMesh = { verts: Float32Array; indices: Uint32Array };
export type RealPlate = {
	mesh: PlateMesh;
	approaches: Ink;
	k: number;
	soma: Point;
	dMax: number;
	lastBirth: number;
	termD?: number[];
	arrivals?: number[];
};

let textures: Promise<{ ink: HTMLImageElement; meta: HTMLImageElement } | undefined> | undefined;
async function loadImage(src: string) {
	const image = new Image();
	image.src = src;
	await image.decode();
	return image;
}
export const loadRealPlate = () =>
	(textures ??= Promise.all([
		loadImage('/ink/cajal-ink.webp'),
		loadImage('/ink/cajal-meta.png')
	]).then(
		([ink, meta]) => ({ ink, meta }),
		() => undefined
	));

const RAD = Math.PI / 180;
const bearing = (x: number, y: number) => Math.atan2(y, x) / RAD;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(x, b));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (x: number, a: number, b: number) => {
	const t = clamp((x - a) / (b - a), 0, 1);
	return t * t * (3 - 2 * t);
};
const step = rimDeg[1] - rimDeg[0];
const at = (values: number[], angle: number) => {
	const t = (angle - rimDeg[0]) / step;
	const i = Math.min(Math.floor(t), values.length - 2);
	return mix(values[i], values[i + 1], t - i);
};
function gauss(p: number, x: number[], v: number[], sigma: number) {
	let sum = 0,
		weight = 0;
	for (let j = 0; j < x.length; j++) {
		const g = Math.exp(-(((p - x[j]) / sigma) ** 2) / 2);
		sum += v[j] * g;
		weight += g;
	}
	return sum / weight;
}
function through(x: number[], v: number[], x0: number[], v0: number[]) {
	const X = [...x, ...x0],
		V = [...v, ...v0],
		residual = new Array<number>(v.length);
	for (let pass = 0; pass < 12; pass++) {
		for (let i = 0; i < v.length; i++) residual[i] = v[i] - gauss(x[i], X, V, 8);
		for (let i = 0; i < v.length; i++) V[i] += residual[i];
	}
	return rimDeg.map((p) => gauss(p, X, V, 8));
}

/** A similarity about the soma, swinging and drawing in the rim to meet the live titles. */
export function fitRealPlate(
	h: number,
	intro: { right: number; bottom: number },
	dots: Point[]
): PolarFit {
	const soma: Point = [
		dots[0][0] * 0.45,
		Math.min(0.85 * h, Math.max(0.8 * h, intro.bottom + 0.165 * h))
	];
	const [sx, sy] = soma;
	const k = Math.hypot(dots[0][0] - sx, dots[0][1] - sy) / 700;
	const turn = clamp(bearing(intro.right + 24 - sx, intro.bottom + 24 - sy) + 31, -9, 4);
	const b = tips.map(({ x, y }) => bearing(x - cx, y - cy));
	const land = dots.map(([x, y]): Point => [x - 44 - sx, y + 9 - sy]);
	const swing = through(
		b,
		b.map((angle, i) => bearing(...land[i]) - angle - turn),
		[-240, -200, -165, -140, -105, -85, 30, 50, 70, 120, 160, 195, 220],
		[-6, -12, -12, -12, 0, 0, 0, 0, 0, -6, -12, -12, -12]
	);
	const raw = rimDeg.map((p, i) =>
		Math.abs(p) < 80
			? Math.min(
					1.06,
					land[0][0] / (k * Math.cos(clamp(p + turn + swing[i], -80, 80) * RAD) * rimR[i])
				)
			: 1
	);
	const draw0 = rimDeg.map((p) => gauss(p, rimDeg, raw, 4));
	const ratios = tips.map(
		({ x, y }, i) => Math.hypot(...land[i]) / (k * Math.hypot(x - cx, y - cy) * at(draw0, b[i]))
	);
	const draw = through(b, ratios, [-85, -65, 20, 40], [1, 1, 1, 1]).map((r, i) => r * draw0[i]);
	const fit = (x: number, y: number, out: Point = [0, 0]) => {
		const dx = x - cx,
			dy = y - cy;
		const r = Math.hypot(dx, dy),
			b = bearing(dx, dy);
		const e = smooth(r, 60, at(rimR, b));
		const a = (b + turn + at(swing, b) * e) * RAD;
		const q = r * (1 + (at(draw, b) - 1) * e) * k;
		out[0] = sx + q * Math.cos(a);
		out[1] = sy + q * Math.sin(a);
		return out;
	};
	return { fit, k, soma, turn };
}

/** When ink out of the soma reaches `d` plate px, ms: it slows as √t, as ink soaks along paper. */
const FLOW = 28,
	HEAD = Math.sqrt(120);
const birthAt = (d: number) => (d / FLOW + HEAD) ** 2 - HEAD ** 2;
const WET = 460; // ms in which new ink dries back to the pen's own marks
/** Plate px by which a full signal swells the ink. */
export const SOAK = 2;
const SAMPLES = 64;
const BEAD_AT = [0.58, 0.36, 0.64, 0.45, 0.52];
const BEAD_HEIGHT = [0.55, 0.85, 0.7, 0.9, 0.6];
function approaching(fit: PolarFit, dots: Point[], birth: (d: number) => number) {
	const { k } = fit,
		kp = Math.min(k, 1.3),
		dotRadiusCss = 6.2 * Math.max(1, kp);
	const pieces = new Float32Array(tips.length * SAMPLES * 21);
	const beads = new Float32Array(tips.length * 9);
	const termD: number[] = [],
		arrivals: number[] = [];
	tips.forEach((tip, i) => {
		const [ax, ay] = fit.fit(tip.x, tip.y),
			[dx, dy] = dots[i];
		const [px, py] = fit.fit(tip.x - 8 * tip.tx, tip.y - 8 * tip.ty);
		const L = Math.hypot(dx - ax, dy - ay),
			E = L / kp;
		const tangentLength = Math.hypot(ax - px, ay - py);
		let tx = (ax - px) / tangentLength,
			ty = (ay - py) / tangentLength;
		if (i === 0) {
			tx = 0.35 * tx + (0.65 * (dx - ax)) / L;
			ty = 0.35 * ty + (0.65 * (dy - ay)) / L;
		}
		const along = (0.38 * L) / Math.hypot(tx, ty);
		const bx = ax + tx * along,
			by = ay + ty * along;
		const c = dx - 0.45 * L,
			mask = 1 << i;
		const points = Array.from({ length: SAMPLES }, (_, j) => {
			const u = j / (SAMPLES - 1),
				v = 1 - u,
				s = u * E;
			const bead = BEAD_HEIGHT[i] * Math.exp(-(((s - BEAD_AT[i] * E) / 3.4) ** 2));
			const flare = 0.6 * smooth(s, E - 13, E - 4);
			const rough = 1 + 0.18 * Math.sin(2.1 * s + dy) * Math.sin(0.83 * s + 2);
			return {
				x: v ** 3 * ax + 3 * u * v ** 2 * bx + 3 * u ** 2 * v * c + u ** 3 * dx,
				y: v ** 3 * ay + 3 * u * v ** 2 * by + 3 * u ** 2 * v * dy + u ** 3 * dy,
				w: (2 * (0.72 + 0.12 * u + bead + flare) * rough * kp) / k,
				d: tip.d + (u * L) / k
			};
		});
		points.forEach((p, j) => {
			const a = points[Math.max(0, j - 1)],
				b = points[Math.min(SAMPLES - 1, j + 1)];
			pieces.set(
				[
					a.x,
					a.y,
					p.x,
					p.y,
					b.x,
					b.y,
					(a.w + p.w) / 2,
					(p.w + b.w) / 2,
					1,
					1,
					(a.d + p.d) / 2,
					(p.d + b.d) / 2,
					0,
					0,
					0,
					mask,
					birth(a.d),
					birth(p.d),
					birth(b.d),
					p.w,
					1
				],
				(i * SAMPLES + j) * 21
			);
		});
		const d = (termD[i] = tip.d + L / k),
			ms = (arrivals[i] = birth(d));
		beads.set([dx, dy, dotRadiusCss / k, 1, d, 0, mask, 1, ms], i * 9);
	});
	const approaches: Ink = { pieces, dots: beads };
	return { approaches, termD, arrivals };
}

function grid(nx: number, ny: number) {
	let indices: Uint32Array | undefined;
	return (fit: (x: number, y: number, out: Point) => Point, crop = PHONE_CROP): PlateMesh => {
		const verts = new Float32Array((nx + 1) * (ny + 1) * 4),
			out: Point = [0, 0];
		for (let y = 0, j = 0; y <= ny; y++) {
			const v = mix(crop.y0, crop.y1, y / ny);
			for (let x = 0; x <= nx; x++) {
				const u = mix(crop.x0, crop.x1, x / nx);
				fit(u * W, v * H, out);
				verts[j++] = out[0];
				verts[j++] = out[1];
				verts[j++] = u;
				verts[j++] = v;
			}
		}
		if (!indices) {
			indices = new Uint32Array(nx * ny * 6);
			for (let y = 0, j = 0; y < ny; y++)
				for (let x = 0; x < nx; x++) {
					const a = y * (nx + 1) + x,
						b = a + nx + 1;
					indices[j++] = a;
					indices[j++] = b;
					indices[j++] = a + 1;
					indices[j++] = a + 1;
					indices[j++] = b;
					indices[j++] = b + 1;
				}
		}
		return { verts, indices };
	};
}
const desktop = grid(Math.ceil(W / 8), Math.ceil(H / 8));
const phone = grid(24, 16);

export function buildRealPlateDesktop(
	home: HTMLElement,
	figure: HTMLElement,
	essays: HTMLElement[],
	birth = birthAt
): RealPlate {
	const origin = figure.getBoundingClientRect();
	const { right, bottom } = home.querySelector('[data-intro]')!.getBoundingClientRect();
	const dots = dotsBeside(essays, origin);
	const fitted = fitRealPlate(
		origin.height,
		{ right: right - origin.left, bottom: bottom - origin.top },
		dots
	);
	const mesh = desktop(fitted.fit, { x0: 0, x1: 1, y0: 0, y1: 1 });
	const pen = approaching(fitted, dots, birth);
	return {
		mesh,
		...pen,
		k: fitted.k,
		soma: fitted.soma,
		dMax,
		lastBirth: Math.max(birth(dMax), ...pen.arrivals)
	};
}

const empty: Ink = { pieces: new Float32Array(0), dots: new Float32Array(0) };
export function buildRealPlatePhone(figure: HTMLElement): RealPlate {
	const w = figure.clientWidth,
		h = figure.clientHeight;
	const { x0, x1, y0, y1 } = PHONE_CROP;
	const kx = w / ((x1 - x0) * W),
		ky = h / ((y1 - y0) * H);
	const fit = (x: number, y: number, out: Point) => {
		out[0] = (x - x0 * W) * kx;
		out[1] = (y - y0 * H) * ky;
		return out;
	};
	return {
		mesh: phone(fit),
		approaches: empty,
		k: Math.min(kx, ky),
		soma: fit(cx, cy, [0, 0]),
		dMax,
		lastBirth: birthAt(dMax)
	};
}

/** How many plucks of the pointer the plate feels at once. */
export const PLUCKS = 24;
// The renderer supplies its common vertex and fragment utilities before these shader bodies.
export const PLATE_VERTEX = `
uniform highp sampler2D uMetaTex;
uniform int uPlucks;
uniform vec2 uSoma;
uniform float uDMax;
uniform vec4 uPluck[${PLUCKS}]; // where, and the drag there now (css px)
layout(location=0) in vec2 aPos;
layout(location=1) in vec2 aUv;
out vec2 vUv;
out float vTouch;
void main() {
	ivec2 size = textureSize(uMetaTex, 0);
	vec3 m = texelFetch(uMetaTex, clamp(ivec2(aUv * vec2(size)), ivec2(0), size - 1), 0).rgb;
	// Each pluck drags the fibres along and, divergence-free, round either side of it.
	vec2 o = vec2(0), s = aPos - uSoma;
	vTouch = 0.;
	for (int i = 0; i < uPlucks; i++) {
		vec2 r = aPos - uPluck[i].xy, v = uPluck[i].zw;
		float weight = exp(-dot(r, r) / 6400.);
		o += weight * (v - (v.x * r.y - v.y * r.x) / 3200. * vec2(r.y, -r.x));
		vTouch += weight * length(v) / 4.;
	}
	vTouch = clamp(vTouch, 0., 1.) * uGain;
	o *= m.b;
	// The cell body breathes, and a signal that reaches it makes it pump and the limbs draw in
	// after it. On its way there it throws its own branch to one side.
	float r = max(length(s), 1.), body = exp(-r * r / 8100.), pump = .022 * sin(uBreeze.y);
	vec2 away = s / r;
	vec3 near[9];
	if (uWaves > 0) for (int j = 0; j < 9; j++)
		near[j] = texelFetch(uMetaTex, clamp(ivec2(aUv * vec2(size)) + 3 * ivec2(j % 3 - 1, j / 3 - 1), ivec2(0), size - 1), 0).rgb;
	for (int i = 0; i < uWaves; i++) {
		float kick = uKick[i];
		if (kick == 0.) continue;
		if (uMask[i] == 63) {
			float ms = uWave[i].x / uWave[i].y;
			pump -= .014 * kick * swing(ms);
			o -= m.b * kick * uK * away * swing(ms - r / (1.3 * uK));
			continue;
		}
		// Only as much as there is of its branch round here, so that the fibres beside it give way
		// by degrees and the drawing never tears.
		float n = 0., d = 0.;
		for (int j = 0; j < 9; j++) if ((int(round(near[j].g * 255.)) & uMask[i]) != 0) { n++; d += near[j].r; }
		if (n > 0.) o += m.b * kick * uK * min(n / 4., 1.) * vec2(-away.y, away.x) * swing(since(i, d / n * uDMax));
	}
	gl_Position = place(uAt + sway(aPos, m.b) + uGain * (o + pump * body * s));
	vUv = aUv;
}`;
export const PLATE_FRAGMENT = `
uniform highp sampler2D uInkTex, uMetaTex;
uniform float uDMax, uAge, uBoost[6];
uniform int uHide;
uniform vec3 uPal[17];
${DAY_INK}
in vec2 vUv;
in float vTouch;
vec3 meta(ivec2 p, ivec2 size) {
	return texelFetch(uMetaTex, clamp(p, ivec2(0), size - 1), 0).rgb;
}
float hash(vec2 p) { vec3 a = fract(p.xyx * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float noise(vec2 p) {
	vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float density(vec2 uv, float lod) { return 1. - textureLod(uInkTex, uv, lod).r; }
float sinceBirth(float d) {
	float born = d / ${FLOW.toFixed(1)} + ${HEAD.toFixed(4)};
	return uAge - born * born + ${(HEAD ** 2).toFixed(1)};
}
// Blurred ink times the signal where that ink is, so the light has no seam between two branches.
float tapAt(vec2 uv, ivec2 size) {
	vec3 m = meta(ivec2(uv * vec2(size)), size);
	int mask = int(round(m.g * 255.));
	float d = m.r * uDMax;
	if ((mask & ~uHide) == 0 || sinceBirth(d) <= 0.) return 0.;
	return density(uv, 3.) * max(lift(d, mask), .55 * vTouch);
}
float halo(vec2 uv, ivec2 size) {
	vec2 px = 1. / vec2(textureSize(uInkTex, 0));
	if (density(uv, 5.) < .004) return 0.;
	float s = 38. * tapAt(uv, size);
	for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; s += 46. * tapAt(uv + 7. * px * vec2(cos(a), sin(a)), size); }
	for (int i = 0; i < 10; i++) { float a = (float(i) + .5) * .62832; s += 17. * tapAt(uv + 16. * px * vec2(cos(a), sin(a)), size); }
	return s / 484.;
}
void main() {
	if (uAge <= 0.) discard;
	bool awake = uWaves > 0 || vTouch > .02;
	float raw = texture(uInkTex, vUv).r;
	float ink = smoothstep(.1, .8, 1. - raw);
	if (ink <= .002 && !awake && uAge > 1e6) discard;
	ivec2 size = textureSize(uMetaTex, 0);
	vec2 uv = vUv * vec2(size);
	int mask = int(round(meta(ivec2(uv), size).g * 255.));
	if (mask == 0 ? !awake : (mask & ~uHide) == 0) discard;
	vec2 p = uv - .5, t = fract(p);
	ivec2 j = ivec2(floor(p));
	float d0 = mix(meta(j, size).r, meta(j + ivec2(1, 0), size).r, t.x);
	float d1 = mix(meta(j + ivec2(0, 1), size).r, meta(j + 1, size).r, t.x);
	float d = mix(d0, d1, t.y) * uDMax;
	float since = sinceBirth(d);
	if (mask != 0 && since <= 0.) discard;
	float q = mask == 0 ? 0. : max(lift(d, mask), .55 * vTouch);
	float wet = 1. - smoothstep(0., ${WET.toFixed(1)}, since);
	float swell = max(q, .7 * wet), cov = 0.;
	if (mask != 0) {
		float dark = 1. - raw;
		if (swell > .04)
			dark = max(dark, 1.5 * swell * (1. - smoothstep(.22, .5, density(vUv, 3.))) * density(vUv, 1.));
		cov = smoothstep(.1, .8, dark) * smoothstep(0., .25, since / 120. - .8 * (1. - ink));
		float g = 1.;
		for (int i = 0; i < 6; i++) if ((mask >> i & 1) == 1) g = max(g, uBoost[i]);
		cov *= min(1., .94 + .08 * (g - 1.) + .06 * swell);
	}
	vec3 paper = uPaper;
	if (awake) {
		float a = 1. - exp(-3.6 * halo(vUv, size));
		if (a == 0. && cov <= .002) discard;
		paper = mix(mix(paper, HEX(0xDCE2E0), a), HEX(0xB4C5CC), .5 * a * a);
		paper = mix(uPaper, paper, feather());
	} else if (cov <= .002) discard;
	vec3 col = uPal[16];
	if (q > 0.) {
		vec2 plate = vUv * vec2(textureSize(uInkTex, 0)) / 1.5;
		col = charge(clamp(q * (.86 + .26 * noise(plate / 2.6)), 0., 1.));
	}
	color = vec4(mix(paper, col, cov * feather()), 1.);
}`;

/** The GPU state of the indexed plate. The renderer retains its inputs across context loss. */
export function realPlateGpu(gl: WebGL2RenderingContext) {
	const held = {
		mesh: null as PlateMesh | null,
		dMax: 0,
		textures: null as [HTMLImageElement, HTMLImageElement] | null
	};
	let inkTex: WebGLTexture | null = null,
		metaTex: WebGLTexture | null = null;
	let vao: WebGLVertexArrayObject | null = null,
		vertices: WebGLBuffer | null = null;
	let previous: Uint32Array | undefined;
	const texture = (
		target: WebGLTexture | null,
		image: HTMLImageElement,
		unit: number,
		filter: number
	) => {
		const tex = target ?? gl.createTexture();
		if (!tex) return null;
		gl.activeTexture(unit);
		gl.bindTexture(gl.TEXTURE_2D, tex);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
		const mipmapped = filter === gl.LINEAR_MIPMAP_LINEAR;
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mipmapped ? gl.LINEAR : filter);
		try {
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
			if (mipmapped) gl.generateMipmap(gl.TEXTURE_2D);
			if (gl.getError() === gl.NO_ERROR) return tex;
		} catch {
			// An unusable image can throw instead of setting a GL error.
		}
		gl.deleteTexture(tex);
		return null;
	};
	const gpu = {
		get ready() {
			return !!held.mesh?.indices.length && !!inkTex && !!metaTex && !!vao;
		},
		get dMax() {
			return held.dMax;
		},
		restore(linked: boolean) {
			inkTex = metaTex = vao = vertices = null;
			previous = undefined;
			if (!linked) return;
			if (held.textures) gpu.textures(...held.textures);
			if (held.mesh) gpu.mesh(held.mesh, held.dMax);
		},
		textures(ink: HTMLImageElement, meta: HTMLImageElement) {
			if (inkTex && metaTex && held.textures?.[0] === ink && held.textures[1] === meta) return;
			held.textures = [ink, meta];
			if (gl.isContextLost()) return;
			const size = Math.max(
				ink.naturalWidth,
				ink.naturalHeight,
				meta.naturalWidth,
				meta.naturalHeight
			);
			if (size <= gl.getParameter(gl.MAX_TEXTURE_SIZE)) {
				while (gl.getError() !== gl.NO_ERROR) {
					// Discard errors from earlier GL work before attributing errors to this upload.
				}
				gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
				gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
				inkTex = texture(inkTex, ink, gl.TEXTURE0, gl.LINEAR_MIPMAP_LINEAR);
				if (inkTex) metaTex = texture(metaTex, meta, gl.TEXTURE1, gl.NEAREST);
				if (inkTex && metaTex) return;
			}
			gl.deleteTexture(inkTex);
			gl.deleteTexture(metaTex);
			inkTex = metaTex = null;
		},
		mesh(mesh: PlateMesh | null, dMax: number) {
			held.mesh = mesh;
			held.dMax = dMax;
			if (!mesh) return;
			if (!vao) {
				vao = gl.createVertexArray();
				vertices = gl.createBuffer();
				gl.bindVertexArray(vao);
				gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
				for (let i = 0; i < 2; i++) {
					gl.enableVertexAttribArray(i);
					gl.vertexAttribPointer(i, 2, gl.FLOAT, false, 16, 8 * i);
				}
				gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
			}
			gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
			gl.bufferData(gl.ARRAY_BUFFER, mesh.verts, gl.STATIC_DRAW);
			if (previous !== mesh.indices) {
				gl.bindVertexArray(vao);
				gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
				previous = mesh.indices;
			}
			gl.bindVertexArray(null);
		},
		draw() {
			gl.bindVertexArray(vao);
			gl.drawElements(gl.TRIANGLES, held.mesh!.indices.length, gl.UNSIGNED_INT, 0);
		}
	};
	return gpu;
}

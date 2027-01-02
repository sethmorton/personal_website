// The signals that run through the ink: their shape in time, and how the shaders draw them.

/** A signal front; distances are plate px along the fibres, `inward` runs from D back to the soma. */
export type Wave = {
	/** Fibre groups it runs through, one bit each: essays 0..4, 5 the other fibres. */
	mask: number;
	t0: number;
	v: number;
	inward: boolean;
	D: number;
	strength: number;
	hover: boolean;
	fadeAt?: number;
	/** By day, plate px by which its front throws the ink, and to which side; ALL draws it in. */
	kick?: number;
};
export const ALL = 63;
// Calcium-transient shape (GCaMP6f rises in ~50 ms and decays over a few hundred ms).
const RISE = 60;
const TAIL = 420;
// By day a shorter one, scaled to peak at 1, so that it is seen to travel.
const DAY_RISE = 45;
const DAY_TAIL = 190;
export const DAY_BEAT = [
	DAY_RISE,
	DAY_TAIL,
	(1 + DAY_TAIL / DAY_RISE) ** (DAY_RISE / DAY_TAIL) * (1 + DAY_RISE / DAY_TAIL),
	1
];
export const NIGHT_BEAT = [RISE, TAIL, 1, 0];
// What a front throws swings back past its place and dies, as a plucked fibre does (pluck.ts).
const SWING = 460; // ms
const DAMP = 260;
const RING = 5 * DAMP;
export const drainFront = (wv: Wave, now: number) =>
	wv.fadeAt === undefined ? 0 : 2.2 * Math.max(0, now - wv.fadeAt);

/** The wave's strength at `now`, or 0 once it has died out or run its length. */
export const waveStrength = (wv: Wave, now: number, day: boolean) => {
	// A signal let go drains at once, but what it has set swinging comes to rest by itself.
	if (day && wv.hover)
		return drainFront(wv, now) > wv.D + 360 && wv.v * (now - wv.t0 - RING) > wv.D ? 0 : wv.strength;
	return wv.v * (now - wv.t0 - 4 * TAIL) > wv.D
		? 0
		: wv.strength * (wv.fadeAt === undefined ? 1 : Math.max(0, 1 - (now - wv.fadeAt) / 180));
};

export const WAVES = 12;
/** What a signal turns the ink by day: still a Prussian pigment, freshly wet. */
export const COBALT = `const vec3 COBALT = vec3(.02, .36, .68);
`;
export const SIGNALS = `
uniform int uWaves, uMask[${WAVES}];
uniform vec4 uWave[${WAVES}], uBeat; // rise, tail, 1 / peak, whether it is day
uniform float uOff[${WAVES}]; // negative for a transient, zero while held, positive when draining
uniform float uKick[${WAVES}];
// Ms since front i passed distance d.
float since(int i, float d) {
	vec4 w = uWave[i];
	return (w.x - (w.w > 0. ? w.w - d : d)) / w.y;
}
float swing(float ms) {
	return ms <= 0. ? 0. : sin(ms * ${((2 * Math.PI) / SWING).toFixed(6)}) * exp(-ms / ${DAMP.toFixed(1)});
}
// How far the fronts of its own signals throw a fibre at distance d: to its side, and either way.
vec2 thrown(float d, int mask) {
	vec2 o = vec2(0);
	for (int i = 0; i < uWaves; i++)
		if (uKick[i] != 0. && uMask[i] != ${ALL} && (uMask[i] & mask) != 0)
			o += swing(since(i, d)) * vec2(uKick[i], abs(uKick[i]));
	return o;
}
// How strongly the signal fronts lift the ink at distance d.
float lift(float d, int mask) {
	float q = 0.;
	for (int i = 0; i < uWaves; i++) {
		vec4 w = uWave[i]; // front, speed, strength, D (negative: outward)
		if ((uMask[i] & mask) == 0 || (w.w < 0. && d > -w.w)) continue;
		float phi = since(i, d);
		if (phi <= 0.) continue;
		float on = w.z * uBeat.z;
		// By day one branch's signal stops short of the cell body, which lights as a whole, and
		// the whole cell's fades out where it ends.
		if (uBeat.w > 0.) {
			if (uMask[i] != ${ALL}) on *= mask == ${ALL} ? 0. : clamp((d - 50.) / 40., 0., 1.);
			else if (w.w < 0.) on *= clamp((-w.w - d) / 40., 0., 1.);
			if (uOff[i] >= 0.) {
				const float HOLD = .68;
				float drain = uOff[i] > 0. ? exp(-max(0., uOff[i] - (abs(w.w) - d)) / 90.) : 1.;
				q = max(q, on / uBeat.z * (1. - exp(-phi / 45.)) *
					(HOLD + (1. - HOLD) * 1.25 * exp(-phi / 190.)) * drain);
				continue;
			}
		}
		q = max(q, on * (1. - exp(-phi / uBeat.x)) * exp(-phi / uBeat.y));
	}
	return uBeat.w > 0. ? min(q, 1.) : q < .04 ? 0. : q;
}
`;
export const DAY_INK = `
#define HEX(h) (vec3(float((h) >> 16 & 255), float((h) >> 8 & 255), float((h) & 255)) / 255.)
// Wet ink: darker than the dry drawing where a signal holds, cobalt only at its front.
vec3 charge(float q) {
	vec3 c = mix(uPal[16], HEX(0x0A3A6E), clamp(q * 4., 0., 1.));
	c = mix(c, HEX(0x08294F), clamp(q * 4. - 1., 0., 1.));
	c = mix(c, HEX(0x071F3E), clamp(q * 4. - 2., 0., 1.));
	return mix(c, HEX(0x55B8E6), clamp(q * 4. - 3., 0., 1.));
}
`;

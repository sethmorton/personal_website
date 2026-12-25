/** A stroke's points {x, y, w, a, d, b} (plate px) in the file form of src/lib/lab/ink.ts. */
export function packStroke(s, { q, W, H }) {
	const steps = (v) => v.map((n, i) => n - (i ? v[i - 1] : 0));
	const xs = steps(s.map((p) => Math.round((p.x / W) * q))),
		ys = steps(s.map((p) => Math.round((p.y / H) * q)));
	return [
		xs.flatMap((x, i) => [x, ys[i]]),
		s.map((p) => Math.max(1, Math.round(p.w * 5))),
		s.map((p) => Math.max(1, Math.round(p.a * 50))),
		0,
		steps(s.map((p) => Math.round(p.d))),
		s.every((p) => p.b === s[0].b) ? s[0].b : s.map((p) => p.b)
	];
}

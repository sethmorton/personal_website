<script lang="ts">
	// A quiet Cajal dendrite in the left margin, beside the text column `beside` (a selector).
	// It grows down the page as you read (`grow: 'scroll'`) or out to the column's end on
	// arrival (`'arrival'`), sways slowly, and remembers you: under `key` it keeps how far you
	// have read and how often you came back, and sprouts spines along what you have read.
	// Wide screens only; static under prefers-reduced-motion; rests while the tab is hidden.
	import { onMount } from 'svelte';

	let { key, beside, grow }: { key: string; beside: string; grow: 'scroll' | 'arrival' } = $props();
	let canvas: HTMLCanvasElement;

	const STORE = 'ink-reading';
	const FRAME_MS = 40; // ~24 fps, like the homepage ink
	const GROW_MS = 600; // the tip eases toward its target with this time constant
	// The homepage plate's ink as RGB triples: paper, Prussian blue, indigo.
	const INK = [247, 245, 236, 77, 128, 159, 0, 53, 102];
	const ink = (a: number) => {
		const f = Math.min(Math.max(a, 0), 1) * 2,
			i = Math.min(f | 0, 1),
			u = f - i;
		const c = (j: number) => Math.round(INK[3 * i + j] + (INK[3 * i + 3 + j] - INK[3 * i + j]) * u);
		return `rgb(${c(0)} ${c(1)} ${c(2)})`;
	};

	/** Seeded mulberry32: the same dendrite for the same key, every visit. */
	const random = (s: string) => {
		let seed = [...s].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261);
		return () => {
			seed = (seed + 0x6d2b79f5) | 0;
			let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
			r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
			return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
		};
	};

	onMount(() => {
		const wide = matchMedia('(min-width: 1120px)');
		const motion = matchMedia('(prefers-reduced-motion: reduce)');
		const ctx = canvas.getContext('2d')!;
		const rand = random(key);
		// Geometry down the stem, y in px from its root: the stem's meander, beads, twigs, spines.
		const phase = [rand() * 6.3, rand() * 6.3];
		const beads: number[][] = [], // [y, r]
			twigs: number[][] = [], // [y, side, length, angle]
			spines: number[][] = []; // [y, side, length, visits needed]
		for (let y = 30 + rand() * 30; y < 30000; y += 22 + rand() * 30) beads.push([y, 1 + rand()]);
		for (let y = 60 + rand() * 60; y < 30000; y += 80 + rand() * 120)
			twigs.push([y, twigs.length % 2 ? 1 : -1, 22 + rand() * 38, 0.45 + rand() * 0.45]);
		for (let y = 40; y < 30000; y += 16 + rand() * 30)
			spines.push([y, rand() < 0.5 ? -1 : 1, 3 + rand() * 3, 1 + Math.floor(rand() * 3)]);

		const memory: Record<string, { p: number; v: number }> = (() => {
			try {
				return JSON.parse(localStorage.getItem(STORE) ?? '{}');
			} catch {
				return {};
			}
		})();
		const mine = (memory[key] ??= { p: 0, v: 0 });
		mine.v = Math.min(mine.v + 1, 3);
		const save = () => localStorage.setItem(STORE, JSON.stringify(memory));
		save();

		let tip = 0,
			last = performance.now(),
			timer = 0,
			raf = 0,
			saved = mine.p;
		const smooth = (a: number, b: number, x: number) => {
			const u = Math.min(Math.max((x - a) / (b - a), 0), 1);
			return u * u * (3 - 2 * u);
		};

		const draw = (now: number) => {
			const col = document.querySelector<HTMLElement>(beside);
			if (!col) return;
			const r = col.getBoundingClientRect();
			const left = r.left + parseFloat(getComputedStyle(col).paddingLeft);
			// The canvas spans the margin up to just short of the text.
			const dpr = devicePixelRatio || 1,
				W = Math.max(0, Math.round(left - 16)),
				H = innerHeight;
			if (canvas.style.width !== `${W}px`) canvas.style.width = `${W}px`;
			if (canvas.width !== Math.round(W * dpr)) canvas.width = Math.round(W * dpr);
			if (canvas.height !== Math.round(H * dpr)) canvas.height = Math.round(H * dpr);
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.clearRect(0, 0, W, H);
			if (left < 160) return; // no room beside the text
			const cx = left - Math.min(110, left * 0.42),
				// Level with the column's first line, in viewport px, so it scrolls with the text.
				top = r.top + parseFloat(getComputedStyle(col).paddingTop) + 8,
				length = Math.max(0, r.height - 120);
			// How far the reader has come, remembered at its furthest.
			const read = Math.min(1, Math.max(0, (H * 0.65 - top) / Math.max(length, 1)));
			if (grow === 'scroll' && read > mine.p) mine.p = read;
			if (mine.p - saved > 0.05) save(), (saved = mine.p);
			const target = grow === 'arrival' ? length : Math.max(140, mine.p * length);
			const still = motion.matches;
			tip = still ? target : tip + (target - tip) * (1 - Math.exp(-(now - last) / GROW_MS));
			last = now;
			const t = still ? 0 : now;
			// Sideways drift at y: none at the root, a slow current further down.
			const sway = (y: number) =>
				smooth(0, 300, y) *
				(2.2 * Math.sin((2 * Math.PI * t) / 9000 + y / 260) +
					1.2 * Math.sin((2 * Math.PI * t) / 6100 + y / 170));
			const x = (y: number) =>
				cx + 9 * Math.sin(y / 140 + phase[0]) + 4 * Math.sin(y / 61 + phase[1]) + sway(y);
			// Tapering, with the slight swell and pinch of a hand-inked fibre.
			const width = (y: number) =>
				(0.75 + 1.4 * Math.exp(-y / 700)) * (1 + 0.3 * Math.sin(y / 11 + phase[1]) ** 2);
			const from = Math.max(0, -top - 60),
				to = Math.min(tip, H - top + 60);
			ctx.lineCap = 'round';
			ctx.globalCompositeOperation = 'darken';
			// Soma: a small stippled body where the stem rises, darker at its nucleus.
			const soma = random(key + ':soma');
			ctx.fillStyle = ink(0.9);
			for (let i = 0; i < 70 && top > -40; i++) {
				const a = soma() * 6.3,
					d = Math.sqrt(soma()),
					sx = x(0) + Math.cos(a) * d * 6;
				ctx.beginPath();
				ctx.arc(sx, top + Math.sin(a) * d * 9 - 4, 0.45 + (1 - d) * 0.5, 0, 7);
				ctx.fill();
			}
			// Stem, tapering to a fine growing tip.
			for (let y = from; y < to; y += 12) {
				const end = Math.min(y + 12, to);
				ctx.lineWidth = width(y) * Math.min(1, (tip - y) / 40 + 0.2);
				ctx.strokeStyle = ink(0.72);
				ctx.beginPath();
				for (let s = y; s <= end; s += 3) ctx.lineTo(x(s), top + s);
				ctx.stroke();
			}
			ctx.fillStyle = ink(0.82);
			for (const [y, rad] of beads)
				if (y >= from && y < to - 20) {
					ctx.beginPath();
					ctx.ellipse(x(y), top + y, rad * 0.8, rad * 1.4, 0, 0, 7);
					ctx.fill();
				}
			// Side twigs unfurl behind the tip; spines sprout on the stretch already read.
			for (const [y, side, len, ang] of twigs) {
				if (y < from - 80 || y > to) continue;
				const g = smooth(0, 90, tip - y),
					x0 = x(y),
					y0 = top + y;
				// Down and out at an acute angle, bowing slightly, beaded, sometimes forking.
				const ex = x0 + side * Math.sin(ang) * len * g,
					ey = y0 + Math.cos(ang) * len * g,
					qx = x0 + side * Math.sin(ang) * len * 0.3 * g,
					qy = y0 + Math.cos(ang) * len * 0.62 * g;
				const at = (u: number) => [
					(1 - u) ** 2 * x0 + 2 * u * (1 - u) * qx + u * u * ex,
					(1 - u) ** 2 * y0 + 2 * u * (1 - u) * qy + u * u * ey
				];
				ctx.lineWidth = Math.max(0.6, width(y) * 0.6);
				ctx.strokeStyle = ink(0.62);
				ctx.beginPath();
				ctx.moveTo(x0, y0);
				ctx.quadraticCurveTo(qx, qy, ex, ey);
				if (len > 40) {
					const [fx, fy] = at(0.55);
					ctx.moveTo(fx, fy);
					ctx.lineTo(fx + side * len * 0.22 * g, fy + len * 0.3 * g);
				}
				ctx.stroke();
				ctx.fillStyle = ink(0.75);
				for (const u of [0.45, 1]) {
					const [bx, by] = at(u);
					ctx.beginPath();
					ctx.ellipse(bx, by, (0.5 + u * 0.4) * g, (0.8 + u * 0.5) * g, 0, 0, 7);
					ctx.fill();
				}
			}
			const reach = grow === 'arrival' ? tip : Math.min(tip, mine.p * length);
			for (const [y, side, len, need] of spines) {
				if (need > mine.v || y < from || y > reach - 20) continue;
				const g = smooth(20, 70, reach - y),
					x0 = x(y),
					y0 = top + y;
				const ex = x0 + side * len * 0.85 * g,
					ey = y0 + len * 0.5 * g;
				ctx.lineWidth = 0.7;
				ctx.strokeStyle = ctx.fillStyle = ink(0.78);
				ctx.beginPath();
				ctx.moveTo(x0, y0);
				ctx.lineTo(ex, ey);
				ctx.stroke();
				ctx.beginPath();
				ctx.arc(ex, ey, 0.9 * g, 0, 7);
				ctx.fill();
			}
		};

		// 24 fps while it can be seen and may move; otherwise one frame per scroll or resize.
		const loop = () => {
			timer = 0;
			draw(performance.now());
			if (!motion.matches && wide.matches && !document.hidden)
				timer = window.setTimeout(loop, FRAME_MS);
		};
		const once = () => {
			if (!raf && !timer)
				raf = requestAnimationFrame(() => {
					raf = 0;
					draw(performance.now());
				});
		};
		const restart = () => {
			clearTimeout(timer);
			timer = 0;
			loop();
		};
		const off = new AbortController(),
			signal = off.signal;
		addEventListener('scroll', once, { passive: true, signal });
		addEventListener('resize', once, { signal });
		document.addEventListener('visibilitychange', restart, { signal });
		motion.addEventListener('change', restart, { signal });
		wide.addEventListener('change', restart, { signal });
		loop();
		return () => {
			off.abort();
			clearTimeout(timer);
			cancelAnimationFrame(raf);
			save();
		};
	});
</script>

<canvas bind:this={canvas} class="margin-dendrite" aria-hidden="true"></canvas>

<style>
	.margin-dendrite {
		display: none;
	}
	@media (min-width: 1120px) {
		.margin-dendrite {
			display: block;
			position: fixed;
			left: 0;
			top: 0;
			height: 100vh;
			pointer-events: none;
			mix-blend-mode: darken;
		}
	}
</style>

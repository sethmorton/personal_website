// The ground the homepage cell grows over: a strip of grass along the foot of the page, in the
// same ink. Every blade can be counted, as in Rawls's thought experiment (philosophy page), and
// a counted one stays gold. It moves in a light wind and parts around the pointer.

import { isNight, onLight } from './daylight';
import { seeded } from './plateInk';

type Blade = {
	x: number;
	tall: number;
	lean: number; // px its tip hangs to one side
	bow: number; // px its middle bends the other way
	wide: number;
	tone: number; // 0 far and pale .. TONES - 1 near and dark
	phase: number;
};

export type Meadow = { blades: readonly Blade[]; width: number };

const TONES = 4;
const FRAME_MS = 45;
const REACH = 100; // tallest blade, px
const POP_MS = 1100;

const smooth = (a: number, b: number, x: number) => {
	const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
	return u * u * (3 - 2 * u);
};

/**
 * Tufts, not a lawn: blades fanning out of shared roots over `w` px, the same on every visit.
 * `room(x)` is how tall the grass may stand at x without touching the text above it.
 */
export function sow(w: number, room: (x: number) => number): Blade[] {
	const rand = seeded(1971); // A Theory of Justice
	const blades: Blade[] = [];
	for (let root = -6; root < w + 6; ) {
		const lush = 0.5 + 0.5 * Math.sin(root / 120 + 1) * Math.sin(root / 310 + 0.6);
		const vigour = (0.3 + 0.7 * lush) * (0.55 + 0.45 * rand());
		const n = 3 + Math.floor(rand() * 4 + 6 * vigour);
		for (let i = 0; i < n; i++) {
			const fan = (i + rand()) / n - 0.5; // -0.5 .. 0.5 across the tuft
			const full = 14 + (REACH - 14) * vigour * (1 - 1.1 * Math.abs(fan)) * (0.55 + 0.45 * rand());
			const tall = Math.max(9, full * Math.min(1, room(root) / REACH));
			const x = root + fan * n * 2.7;
			// A blade rooted past either edge is mirrored back in, so every one can be seen and counted.
			const inside = x < 3 ? 6 - x : x > w - 3 ? 2 * (w - 3) - x : x;
			const side = inside === x ? 1 : -1;
			blades.push({
				x: inside,
				tall,
				lean: side * tall * (fan * 1.15 + (rand() - 0.5) * 0.3),
				bow: -side * tall * fan * 0.25,
				wide: 1 + 1.9 * rand() * (0.4 + tall / REACH),
				tone: Math.floor(rand() ** 0.8 * TONES),
				phase: rand() * 6.28
			});
		}
		root += 13 + 26 * rand() + (rand() < 0.22 ? 30 * rand() : 0);
	}
	return blades;
}

/**
 * Mounts the grass on `canvas`, a strip along the foot of `page`. `counted` holds the counted
 * blades' numbers; `onCount(n, of)` follows them, `onNear` tells whether the pointer is in the
 * grass. `growIn` (ms) lets it come up after that long, or null: it is already there.
 */
export function mountGrass(
	page: HTMLElement,
	canvas: HTMLCanvasElement,
	counted: Set<number>,
	growIn: number | null,
	onCount: (n: number, of: number) => void,
	onNear: (near: boolean) => void,
	onFinish: (meadow: Meadow) => void
) {
	const g = canvas.getContext('2d')!;
	const motion = matchMedia('(prefers-reduced-motion: reduce)');
	let gold = '',
		inks: string[] = []; // each tone's, then the aimed blade's and the counted ones'
	const ink = () => {
		const css = getComputedStyle(canvas);
		const [paper, own] = ['--paper', '--grass'].map((v) => css.getPropertyValue(v));
		gold = css.getPropertyValue('--gold');
		inks = Array.from(
			{ length: TONES },
			(_, i) => `color-mix(in srgb, ${own} ${30 + 18 * i}%, ${paper})`
		);
		inks.push(`color-mix(in srgb, ${gold} 70%, ${own})`, gold);
	};
	let blades: Blade[] = [];
	let w = 0,
		h = 0,
		root = 0, // where the growth spreads from: under the cell body
		raf = 0,
		timer = 0,
		drawn = 0,
		seen = false,
		aimed = -1,
		near = false;
	// At night it is up in time for the seed, from where that lands outwards.
	const night = isNight(),
		growMs = night ? 900 : 1700;
	const start = growIn === null || motion.matches ? -Infinity : performance.now() + growIn;
	const pointer = { x: -1e4, y: -1e4, push: 0 };
	const pops: { x: number; y: number; n: number; at: number }[] = [];

	const meadow = document.createElement('canvas');
	const pixels = meadow.getContext('2d')!;
	let field: ImageData;
	let clearance: number[] = [];
	const drawMeadow = (time: number, age: number) => {
		if (age <= 0 || !w) return;
		const t = motion.matches ? 0 : time * 0.78;
		const dark = isNight();
		const rand = seeded(625);
		const { data, width, height } = field;
		for (let i = 0; i < width; i++) {
			const x = i * 3;
			const wave = 37 + 15 * Math.cos(x / 98 - t) + 9 * Math.sin(x / 39 + t)
				+ 6 * Math.sin(x / 18 - 2 * t) - 28 * Math.exp(-(((x - pointer.x) / 65) ** 2));
			for (let j = 0; j < height; j++) {
				const z = j * 3;
				const offset = 4 * ((height - j - 1) * width + i);
				const depth = wave + rand() * 58 - 29 - z;
				data[offset] = dark ? 39 : 53;
				data[offset + 1] = 126;
				data[offset + 2] = dark ? 148 : 160;
				data[offset + 3] = Math.min(155, depth * 7) * (0.5 + rand() / 2)
					* smooth(0, 15, clearance[i] - z);
			}
		}
		pixels.putImageData(field, 0, 0);
		g.save();
		g.globalAlpha = smooth(0, 1, age);
		g.imageSmoothingEnabled = false;
		g.drawImage(meadow, 0, h - height * 3, width * 3, height * 3);
		if (dark) {
			g.fillStyle = '#ffed96';
			g.shadowColor = '#ffbb43';
			g.shadowBlur = 9;
			for (let i = 0; i < width; i += 16) {
				const phase = rand() * 6.28;
				const x = i * 3 + 22 + 17 * Math.sin(t + phase);
				const y = h - Math.min(clearance[i], 35 + rand() * 58 + 12 * Math.cos(t * 2 + phase));
				g.globalAlpha = smooth(0, 1, age) * (0.5 + 0.5 * Math.sin(t * 2 + phase)) ** 2;
				g.fillRect(x, y, 3, 3);
			}
		}
		g.restore();
	};

	const layout = () => {
		const dpr = Math.min(2, devicePixelRatio || 1);
		w = canvas.clientWidth;
		h = canvas.clientHeight;
		root = w * (night ? 0.475 : 0.27);
		canvas.width = Math.round(w * dpr);
		canvas.height = Math.round(h * dpr);
		g.setTransform(dpr, 0, 0, dpr, 0, 0);
		g.lineCap = 'round';
		const foot = canvas.getBoundingClientRect();
		const texts = [...page.querySelectorAll('[data-text]')].map((el) => el.getBoundingClientRect());
		const room = (x: number) =>
			texts.reduce(
				(most, t) =>
					x > t.left - foot.left - 30 && x < t.right - foot.left + 30
						? Math.min(most, foot.bottom - t.bottom - 12)
						: most,
				REACH
			);
		blades = sow(w, room);
		meadow.width = Math.max(1, Math.ceil(w / 3));
		meadow.height = Math.ceil(REACH / 3);
		field = pixels.createImageData(meadow.width, meadow.height);
		clearance = Array.from({ length: meadow.width }, (_, i) => room(i * 3));
		onCount(tally(), blades.length);
		draw(performance.now());
	};
	const tally = () => blades.filter((_, i) => counted.has(i)).length;

	/** How far blade b's tip is off its root: its own hang, the wind, and the pointer's push. */
	const tipOf = (b: Blade, t: number) => {
		const wind = motion.matches
			? 0
			: 4.5 * Math.sin(t * 0.8 - b.x * 0.007) + 2.2 * Math.sin(t * 1.9 + b.phase);
		const close = Math.exp(-(((b.x - pointer.x) / 42) ** 2));
		return b.lean + (wind + close * pointer.push) * (b.tall / 70);
	};

	function draw(now: number) {
		const t = now / 1000;
		const age = (now - start) / growMs;
		g.clearRect(0, 0, w, h);
		drawMeadow(t, age);
		const beds: { path: Path2D; rib: Path2D }[] = Array.from({ length: TONES + 2 }, () => ({
			path: new Path2D(),
			rib: new Path2D()
		}));
		blades.forEach((b, i) => {
			const late = 0.5 * (Math.abs(b.x - root) / w);
			const up = smooth(late, late + 0.5, age);
			if (!up) return;
			const { path, rib } = beds[counted.has(i) ? TONES + 1 : i === aimed ? TONES : b.tone];
			const tall = b.tall * up,
				tip = tipOf(b, t) * up;
			const x = b.x + tip,
				y = h - tall,
				mx = b.x + b.bow * up + tip * 0.22,
				my = h - tall * 0.58;
			path.moveTo(b.x - b.wide, h + 2);
			path.quadraticCurveTo(mx - b.wide * 0.8, my, x, y);
			path.quadraticCurveTo(mx + b.wide * 0.8, my, b.x + b.wide, h + 2);
			rib.moveTo(b.x, h + 2);
			rib.quadraticCurveTo(mx, my, x, y);
		});
		// Counted ones first, so the last few left are not lost behind them.
		[TONES + 1, ...beds.keys()].slice(0, -1).forEach((i) => {
			const { path, rib } = beds[i];
			g.fillStyle = g.strokeStyle = inks[i];
			g.globalAlpha = i < TONES ? 0.5 : 0.75;
			g.fill(path);
			g.globalAlpha = 1;
			g.lineWidth = i < TONES ? 0.7 : 1.2;
			g.stroke(rib);
		});
		g.font = 'italic 400 16px Literata, Georgia, serif';
		g.textAlign = 'center';
		g.fillStyle = gold;
		for (const p of pops) {
			const u = (now - p.at) / POP_MS;
			g.globalAlpha = Math.max(0, 1 - u * u);
			g.fillText(String(p.n), p.x, p.y - 7 - 12 * u);
		}
		g.globalAlpha = 1;
	}

	function frame(now: number) {
		raf = 0;
		if (!seen || document.hidden) return;
		pointer.push *= 0.9;
		while (pops.length && now - pops[0].at > POP_MS) pops.shift();
		draw(now);
		// Stepped by a timer, not a standing frame loop. Without motion only a count still moves.
		if (!motion.matches || pops.length) timer = window.setTimeout(wake, FRAME_MS);
	}
	const wake = () => {
		clearTimeout(timer);
		if (!raf) raf = requestAnimationFrame(frame);
	};
	/** Answers the pointer at once, but never faster than the grass is drawn anyway. */
	const nudge = () => {
		const now = performance.now();
		if (now - drawn < FRAME_MS) return;
		drawn = now;
		wake();
	};

	/** The uncounted blade at (x, y) in the strip, if one is within `reach` px. */
	const nearest = (x: number, y: number, reach: number) => {
		let best = -1,
			gap = reach;
		const t = performance.now() / 1000;
		blades.forEach((b, i) => {
			if (counted.has(i)) return;
			const s = Math.min(1, Math.max(0, (h - y) / b.tall));
			// One leaning off the page is met at its edge. Height counts for less: on phones the
			// foot of the screen is hard to tap.
			const bx = Math.min(w, Math.max(0, b.x + tipOf(b, t) * s * s));
			const off = Math.abs(bx - x) + Math.max(0, h - b.tall - y) / 3;
			if (off < gap) [best, gap] = [i, off];
		});
		return best;
	};
	const at = (e: PointerEvent | MouseEvent) => {
		const box = canvas.getBoundingClientRect();
		return [e.clientX - box.left, e.clientY - box.top];
	};
	const move = (e: PointerEvent) => {
		const [x, y] = at(e);
		if (pointer.x > -1e3) {
			const push = pointer.push * 0.7 + (x - pointer.x) * 0.9;
			pointer.push = Math.min(30, Math.max(-30, push));
		}
		pointer.x = y > h - REACH ? x : -1e4;
		const busy = (e.target as Element).closest('a, button');
		aimed = busy || e.pointerType !== 'mouse' ? -1 : nearest(x, y, 13);
		page.style.cursor = aimed < 0 ? '' : 'pointer';
		const inGrass = !busy && y > h - 74 && y < h;
		if (inGrass !== near) onNear((near = inGrass));
		if (y > -40) nudge();
	};
	const away = () => {
		aimed = -1;
		pointer.x = -1e4;
		if (near) onNear((near = false));
	};
	const finish = () => onFinish({ blades, width: w });
	const count = (i: number) => {
		if (i < 0) return;
		counted.add(i);
		aimed = -1;
		const b = blades[i];
		const x = b.x + tipOf(b, performance.now() / 1000);
		const n = tally();
		pops.push({
			x: Math.min(w - 14, Math.max(14, x)),
			y: h - b.tall,
			n,
			at: performance.now()
		});
		onCount(n, blades.length);
		if (n === blades.length) finish();
		wake();
	};
	const press = (e: MouseEvent) => {
		if ((e.target as Element).closest('a, button')) return;
		const [x, y] = at(e);
		if (y > h - REACH - 10) count(nearest(x, y, 22));
	};
	page.addEventListener('pointermove', move, { passive: true });
	page.addEventListener('pointerleave', away);
	page.addEventListener('click', press);
	document.addEventListener('visibilitychange', wake);
	const io = new IntersectionObserver(([entry]) => {
		seen = entry.isIntersecting;
		if (seen) wake();
	});
	io.observe(canvas);
	const relit = () => {
		ink();
		draw(performance.now());
	};
	onLight.add(relit);
	ink();
	const ro = new ResizeObserver(layout);
	ro.observe(page);

	return {
		finish,
		/** Counts the next blade out from under the cell, for the keyboard. */
		next() {
			let best = -1;
			blades.forEach((b, i) => {
				if (counted.has(i)) return;
				if (best < 0 || Math.abs(b.x - w / 2) < Math.abs(blades[best].x - w / 2)) best = i;
			});
			count(best);
		},
		destroy() {
			cancelAnimationFrame(raf);
			clearTimeout(timer);
			io.disconnect();
			ro.disconnect();
			onLight.delete(relit);
			page.style.cursor = '';
			page.removeEventListener('pointermove', move);
			page.removeEventListener('pointerleave', away);
			page.removeEventListener('click', press);
			document.removeEventListener('visibilitychange', wake);
		}
	};
}

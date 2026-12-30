<script lang="ts">
	// The end of the count: each blade gives up a spark that becomes one star, a stippled Saturn
	// gathers among them, and the question is asked. Gold is always a blade; the sky itself is blue.
	import { onMount } from 'svelte';
	import { grain, seeded } from './plateInk';
	import type { Meadow } from './grass';

	let { meadow, dismiss }: { meadow: Meadow; dismiss: () => void } = $props();
	let sky: HTMLDialogElement;
	let canvas: HTMLCanvasElement;
	let planet: HTMLDivElement;
	let copy: HTMLDivElement;

	const TAU = 2 * Math.PI;
	const SETTLED = 9; // s by which every spark is a star and Saturn is whole
	const SATURN_AT = 1.5; // s
	const GLINT = 0.4; // s a tip glows before its spark leaves
	const TRAIL = 14; // grains behind a rising spark

	// Saturn, in units of its plate: 240 x 133, the globe 49 in radius.
	const GLOBE = 49;
	const GLOBE_GRAINS = 26000; // half face away at any moment
	const RING_GRAINS = 15000;
	const STRIDE = 7;
	const [TILT, OPEN] = [-0.32, 0.26]; // roll on the page; sine of the rings' opening
	const DEEP = Math.sqrt(1 - OPEN * OPEN);
	const [LX, LY, LZ] = [-0.8, -0.22, 0.56]; // towards the sun: left, a little up, before us
	const SUN_UP = -LY * DEEP + LZ * OPEN; // the sun's height over the ring plane
	const [GOLD, PALE, CREAM] = [[240, 185, 84], [255, 220, 140], [255, 242, 206]];
	const [BLUE, NIGHT] = [[147, 198, 220], [12, 26, 44]];
	const INKS = [GOLD, PALE, CREAM];

	const clamp = (x: number) => Math.min(1, Math.max(0, x));
	const smooth = (a: number, b: number, x: number, u = clamp((x - a) / (b - a))) => u * u * (3 - 2 * u);
	/** How much ink ring grains carry at radius r: C, B, the Cassini division, A, Encke's gap. */
	const ringInk = (r: number) => {
		if (r < 73) return 0.12 + (0.22 * (r - 61)) / 12;
		if (r < 92) return 0.8 + 0.2 * Math.sin(r * 2.3) * Math.sin(r * 0.9);
		if (r < 96.5) return 0;
		return r > 103.8 && r < 104.8 ? 0 : 0.5;
	};

	function sowSaturn() {
		const rand = seeded(1971);
		// height on the axis, longitude, ink, belt colour, size, scatter, delay
		const globe = new Float32Array(GLOBE_GRAINS * STRIDE);
		for (let i = 0; i < globe.length; i += STRIDE) {
			const up = rand() * 2 - 1, turn = rand() * TAU;
			const wave = up + 0.012 * Math.sin(3 * turn) + 0.008 * Math.sin(7 * turn + 1);
			const belt = Math.sin(13 * wave + 0.6) + 0.5 * Math.sin(31 * wave);
			globe[i] = up;
			globe[i + 1] = turn;
			globe[i + 2] = 0.74 + 0.26 * belt;
			globe[i + 3] = belt + rand() * 0.7 > 0.45 ? 2 : rand() < 0.5 ? 1 : 0;
			globe[i + 4] = 0.17 + rand() * 0.36;
			globe[i + 5] = rand();
			globe[i + 6] = rand() * 0.9;
		}
		// radius, longitude, ink, colour, size, scatter, delay
		const rings = new Float32Array(RING_GRAINS * STRIDE);
		for (let i = 0; i < rings.length; i += STRIDE) {
			let r = 0;
			do r = 61 + rand() * 47;
			while (!ringInk(r));
			rings[i] = r;
			rings[i + 1] = rand() * TAU;
			rings[i + 2] = ringInk(r) * (0.65 + 0.35 * rand());
			rings[i + 3] = rand() < 0.36 ? 2 : rand() < 0.3 ? 1 : 0;
			rings[i + 4] = 0.16 + rand() * 0.34;
			rings[i + 5] = rand();
			rings[i + 6] = 0.5 + (0.9 * (r - 61)) / 47 + rand() * 0.4;
		}
		return { globe, rings };
	}

	/** Saturn is stippled straight into pixels: 28,000 moving grains are too many canvas arcs. */
	function mountSaturn(width: number) {
		const plate = document.createElement('canvas');
		const w = (plate.width = Math.max(1, Math.round(width)));
		const h = (plate.height = Math.max(1, Math.round((width * 5) / 9)));
		const g = plate.getContext('2d')!;
		const image = g.createImageData(w, h);
		const { data } = image;
		const scale = w / 240;
		const [cos, sin] = [Math.cos(TILT) * scale, Math.sin(TILT) * scale];

		function dot(x: number, y: number, size: number, ink: number[], alpha: number) {
			const px = w / 2 + x * cos - y * sin - 0.5, py = h / 2 + x * sin + y * cos - 0.5;
			// Grains still gathering fade towards the plate's edge, so it never shows.
			alpha *= Math.min(1, Math.min(px, w - px, py, h - py) / (12 * scale));
			const r = Math.max(0.6, size * scale);
			alpha *= ((size * scale) / r) ** 2;
			if (alpha < 0.01) return;
			const reach = r + 0.5;
			const x1 = Math.min(w - 1, px + reach), y1 = Math.min(h - 1, py + reach);
			for (let j = Math.max(0, Math.ceil(py - reach)); j <= y1; j++) {
				for (let i = Math.max(0, Math.ceil(px - reach)); i <= x1; i++) {
					const edge = (reach * reach - (i - px) ** 2 - (j - py) ** 2) / (2 * r);
					if (edge <= 0) continue;
					const a = edge < 1 ? edge * alpha : alpha;
					const o = 4 * (j * w + i);
					const all = a + (data[o + 3] / 255) * (1 - a), mix = a / all;
					data[o] += (ink[0] - data[o]) * mix;
					data[o + 1] += (ink[1] - data[o + 1]) * mix;
					data[o + 2] += (ink[2] - data[o + 2]) * mix;
					data[o + 3] = all * 255;
				}
			}
		}

		function drawRings(t: number, front: boolean) {
			for (let i = 0; i < rings.length; i += STRIDE) {
				const formed = 1 - (1 - clamp((t - rings[i + 6]) / 1.9)) ** 3;
				if (!formed) continue;
				const r = rings[i] * (1 + (1 - formed) * (0.15 + rings[i + 5]));
				// Kepler: 26 s round the inner edge, 61 s round the outer.
				const a = rings[i + 1] - (t * TAU) / 26 / (rings[i] / 61) ** 1.5 + (1 - formed) * 1.6;
				const deep = r * Math.sin(a);
				if (deep > 0 !== front) continue;
				const x = r * Math.cos(a), y = deep * OPEN, z = deep * DEEP;
				const lit = x * LX + y * LY + z * LZ;
				let ink = rings[i + 2] * formed;
				// Behind the globe, as the sun sees it, lies its shadow.
				if (lit < 0) ink *= 0.07 + 0.93 * smooth(GLOBE - 2.5, GLOBE + 1, Math.sqrt(r * r - lit * lit));
				dot(x, y, rings[i + 4], INKS[rings[i + 3]], ink);
			}
		}

		function drawGlobe(t: number) {
			dot(0, 0, GLOBE, NIGHT, smooth(0.6, 2.4, t));
			for (let i = 0; i < globe.length; i += STRIDE) {
				const formed = 1 - (1 - clamp((t - globe[i + 6]) / 1.7)) ** 3;
				if (!formed) continue;
				const up = globe[i], out = Math.sqrt(1 - up * up);
				const a = globe[i + 1] - (t * TAU) / 80 + (1 - formed) * 1.2;
				const side = out * Math.sin(a);
				const z = side * DEEP + up * OPEN;
				if (z < 0) continue;
				const x = out * Math.cos(a), y = side * OPEN - up * DEEP;
				let light = Math.max(0, x * LX + y * LY + z * LZ);
				if (up < 0) {
					// The rings' shadow, falling on the far half from the sun.
					const cast = -up / SUN_UP;
					const r = GLOBE * Math.hypot(x + cast * LX, y + cast * LY, z + cast * LZ);
					if (r > 73 && r < 108) light *= 1 - 0.75 * ringInk(r);
				}
				let ink = (0.1 + 0.95 * light) * globe[i + 2] * (0.35 + 0.65 * z);
				// Air: the lit limb keeps a thin blue edge.
				const limb = (1 - z) ** 5 * smooth(-0.2, 0.5, x * LX + y * LY);
				ink += 0.4 * limb;
				if (y > 0) {
					// Leave the globe bare where the front of the rings will cross it.
					const r = GLOBE * Math.hypot(x, y / OPEN);
					if (r > 72 && r < 108.5) ink *= 0.12;
				}
				const seed = globe[i + 5];
				const sunny = light > 0.14 + 0.36 * seed && limb < 0.35 + 0.4 * seed;
				const far = GLOBE * (1 + (1 - formed) * (seed * 1.5 - 0.3));
				dot(x * far, y * far, globe[i + 4], sunny ? INKS[globe[i + 3]] : BLUE, ink * formed);
			}
		}

		return {
			plate,
			draw(t: number) {
				data.fill(0);
				drawRings(t, false);
				drawGlobe(t);
				drawRings(t, true);
				g.putImageData(image, 0, 0);
			}
		};
	}

	const { globe, rings } = sowSaturn();
	const rgb = ([r, g, b]: number[], a = 1) => `rgba(${r}, ${g}, ${b}, ${a})`;
	const [pale, cream, blue] = [rgb(PALE), rgb(CREAM), rgb(BLUE)];

	onMount(() => {
		if (typeof sky.showModal === 'function') sky.showModal();
		else sky.setAttribute('open', '');
		sky.focus();

		const g = canvas.getContext('2d')!;
		const motion = matchMedia('(prefers-reduced-motion: reduce)');
		const { blades, width } = meadow;
		const chance = seeded(1937);
		const glow = document.createElement('canvas');
		glow.width = glow.height = 64;
		const soft = glow.getContext('2d')!;
		const fade = soft.createRadialGradient(32, 32, 0, 32, 32, 32);
		fade.addColorStop(0, rgb(PALE, 0.8));
		fade.addColorStop(0.25, rgb(GOLD, 0.26));
		fade.addColorStop(1, rgb(GOLD, 0));
		soft.fillStyle = fade;
		soft.fillRect(0, 0, 64, 64);

		let w = 0, h = 0, raf = 0, last = 0, clock = 0;
		let saturn: ReturnType<typeof mountSaturn>;
		let seat: DOMRect; // the dialog fills the window, so client rects are canvas ones
		let dust: HTMLCanvasElement;
		let straw: CanvasGradient;
		let stars: ReturnType<typeof place>;
		const pointer = { x: 0, y: 0, toX: 0, toY: 0 };
		const meteor = { at: SETTLED + 1.5, x: 0.16, y: 0.1, side: 1 };

		/** The wind on a blade's tip, px: the homepage's breeze, slowed for the night. */
		const wind = (b: Meadow['blades'][number], t: number) =>
			(5 * Math.sin(t * 0.6 - b.x * 0.007) + 1.8 * Math.sin(t * 1.3 + b.phase)) * (b.tall / 70);

		/** One star per blade, over it where possible, and clear of Saturn and the words. */
		function place() {
			const rand = seeded(1971);
			const kept = [seat, copy.getBoundingClientRect()];
			const taken = (x: number, y: number) =>
				kept.some((r) => ((2 * (x - r.x)) / r.width - 1) ** 4 + ((2 * (y - r.y)) / r.height - 1) ** 4 < 1);
			return blades.map((b) => {
				const start = 0.7 + (1.5 * b.x) / width + rand() * 0.9;
				const fromX = (b.x * w) / width + b.lean + wind(b, start), fromY = h - b.tall;
				let x = 0, y = 0;
				for (let i = 0; i < 24; i++) {
					x = Math.min(w - 6, Math.max(6, fromX + (rand() - 0.5) * (40 + i * 0.05 * w)));
					y = 8 + rand() * (h * 0.87 - 40);
					if (!taken(x, y)) break;
				}
				const light = rand();
				return {
					blade: b, start, fromX, fromY, x, y, light,
					// The breeze carries it out to the right before it settles back.
					viaX: fromX + b.lean + (0.12 + 0.4 * rand()) * (fromY - y),
					viaY: y + (fromY - y) * 0.35,
					lasts: 2.1 + rand() * 1.1,
					r: 0.8 + light ** 3 * 1.3,
					depth: 2 + 7 * light,
					pace: 0.5 + rand() * 0.9,
					phase: rand() * TAU
				};
			});
		}

		function layout() {
			const dpr = Math.min(2, devicePixelRatio || 1);
			w = canvas.clientWidth;
			h = canvas.clientHeight;
			canvas.width = Math.round(w * dpr);
			canvas.height = Math.round(h * dpr);
			g.setTransform(dpr, 0, 0, dpr, 0, 0);
			seat = planet.getBoundingClientRect();
			saturn = mountSaturn(seat.width * dpr);
			stars = place();
			straw = g.createLinearGradient(0, h - 90, 0, h);
			straw.addColorStop(0, rgb(GOLD));
			straw.addColorStop(1, rgb(GOLD, 0.4));

			// The Milky Way, stippled once along the tilt of the rings.
			dust = document.createElement('canvas');
			dust.width = canvas.width;
			dust.height = canvas.height;
			const d = dust.getContext('2d')!;
			d.scale(dpr, dpr);
			d.fillStyle = blue;
			const rand = seeded(625);
			for (let i = (w * h) / 300; i > 0; i--) {
				const x = rand() * w;
				const spread = (rand() + rand() + rand() - 1.5) * h * 0.5;
				d.globalAlpha = 0.14 + 0.34 * rand() ** 3;
				grain(d, x, h * 0.42 - (x - w / 2) * 0.33 + spread, 0.4 + rand() * 0.4);
			}
			draw(clock); // sizing cleared the canvas
			run();
		}

		const bloom = (x: number, y: number, r: number, alpha: number) => {
			g.globalAlpha = alpha;
			g.drawImage(glow, x - r, y - r, 2 * r, 2 * r);
		};

		function drawStar(s: (typeof stars)[number], t: number) {
			const age = t - s.start;
			if (age < -GLINT) return;
			if (age < 0) {
				const tip = (s.blade.x * w) / width + s.blade.lean + wind(s.blade, t);
				bloom(tip, s.fromY, 9, 0.8 * (1 + age / GLINT));
				return;
			}
			const dx = pointer.x * s.depth, dy = pointer.y * s.depth;
			if (age < s.lasts) {
				g.fillStyle = pale;
				for (let k = TRAIL - 1; k >= 0; k--) {
					const p = (age - k * 0.04) / s.lasts;
					if (p < 0) continue;
					const u = 1 - (1 - p ** 1.6) ** 3, v = 1 - u;
					const x = v * v * s.fromX + 2 * u * v * s.viaX + u * u * s.x + u * dx;
					const y = v * v * s.fromY + 2 * u * v * s.viaY + u * u * s.y + u * dy;
					const near = 1 - k / TRAIL, r = k ? 0.4 + near * 0.7 : 1.2;
					g.globalAlpha = 0.85 * near * near;
					if (k) g.fillRect(x - r, y - r, 2 * r, 2 * r);
					else {
						grain(g, x, y, r + (s.r - r) * u);
						bloom(x, y, 8, 0.8);
					}
				}
				return;
			}
			const x = s.x + dx, y = s.y + dy;
			const lock = 1 - (age - s.lasts) / 1.3;
			if (lock > 0) bloom(x, y, 8 + 12 * (1 - lock), 0.9 * lock * lock);
			const breath = 0.8 + 0.2 * Math.sin(t * s.pace + s.phase);
			const alpha = (0.58 + 0.42 * s.light) * breath;
			if (s.light > 0.72) bloom(x, y, 4 + 7 * s.light, 0.45 * breath);
			g.globalAlpha = alpha;
			g.fillStyle = s.light > 0.72 ? cream : pale;
			grain(g, x, y, s.r);
			if (s.light > 0.95) {
				// The brightest few get an engraver's cross.
				g.globalAlpha = alpha * 0.5;
				g.fillRect(x - 7, y - 0.3, 14, 0.6);
				g.fillRect(x - 0.3, y - 7, 0.6, 14);
			}
		}

		function drawMeteor(t: number) {
			const p = (t - meteor.at) / 1.3;
			if (p < 0) return;
			if (p > 1) {
				meteor.at = t + 9 + chance() * 9;
				meteor.side = -meteor.side;
				meteor.x = 0.5 - meteor.side * (0.26 + chance() * 0.18);
				meteor.y = 0.05 + chance() * 0.2;
				return;
			}
			g.fillStyle = blue;
			for (let k = 0; k < 44; k++) {
				const along = (1 - (1 - p) ** 2) * 230 - k * 2.4;
				if (along < 0) break;
				const r = 1.2 * (1 - k / 44) + 0.2;
				g.globalAlpha = Math.sin(p * Math.PI) * (1 - k / 44) ** 1.5;
				const x = meteor.x * w + meteor.side * along;
				g.fillRect(x - r, meteor.y * h + along * 0.36 - r, 2 * r, 2 * r);
			}
		}

		function drawGrass(t: number) {
			const x = w / width;
			g.beginPath();
			for (const b of blades) {
				const root = b.x * x, tip = b.lean + wind(b, t);
				const mid = root + b.bow + tip * 0.22, my = h - b.tall * 0.58;
				g.moveTo(root - b.wide, h + 2);
				g.quadraticCurveTo(mid - b.wide * 0.8, my, root + tip, h - b.tall);
				g.quadraticCurveTo(mid + b.wide * 0.8, my, root + b.wide, h + 2);
			}
			// Its light goes up with the sparks.
			const kept = 1 - 0.2 * smooth(1, 5, t);
			g.fillStyle = g.strokeStyle = straw;
			g.globalAlpha = 0.6 * kept;
			g.fill();
			g.globalAlpha = kept;
			g.lineWidth = 0.6;
			g.stroke();
		}

		function draw(t: number) {
			g.clearRect(0, 0, w, h);
			g.globalAlpha = smooth(0.2, 3, t);
			g.drawImage(dust, pointer.x * 2, pointer.y * 2, w, h);
			if (!motion.matches) drawMeteor(t);
			for (const s of stars) drawStar(s, t);
			if (t > SATURN_AT) {
				saturn.draw(t - SATURN_AT);
				g.globalAlpha = 1;
				const x = seat.x + pointer.x * 11, y = seat.y + pointer.y * 11;
				g.drawImage(saturn.plate, x, y, seat.width, seat.height);
			}
			drawGrass(t);
			g.globalAlpha = 1;
		}

		function frame(now: number) {
			raf = requestAnimationFrame(frame);
			const step = last ? Math.min(0.05, (now - last) / 1000) : 0;
			last = now;
			clock += step;
			const ease = 1 - Math.exp(-2.5 * step);
			pointer.x += (pointer.toX - pointer.x) * ease;
			pointer.y += (pointer.toY - pointer.y) * ease;
			draw(clock);
		}
		/** Starts or resumes the night; without motion, draws it finished and stops. */
		function run() {
			cancelAnimationFrame(raf);
			last = 0;
			if (motion.matches) {
				clock = Math.max(clock, SETTLED);
				pointer.x = pointer.y = 0;
				draw(clock);
			} else if (!document.hidden) raf = requestAnimationFrame(frame);
		}
		const look = (e: PointerEvent) => {
			pointer.toX = 1 - (2 * e.clientX) / w;
			pointer.toY = 1 - (2 * e.clientY) / h;
		};
		const closing = new AbortController(), { signal } = closing;
		const size = new ResizeObserver(layout); // its first report starts the night
		size.observe(canvas);
		size.observe(copy); // the words move when their fonts arrive
		sky.addEventListener('pointermove', look, { passive: true, signal });
		document.addEventListener('visibilitychange', run, { signal });
		motion.addEventListener('change', run, { signal });
		return () => {
			cancelAnimationFrame(raf);
			size.disconnect();
			closing.abort();
		};
	});
</script>

<dialog class="meadow-sky" bind:this={sky} aria-labelledby="life-question" aria-describedby="blade-total" onclose={dismiss}>
	<canvas bind:this={canvas} aria-hidden="true"></canvas>
	<div class="story">
		<div class="planet" bind:this={planet}></div>
		<div class="copy" bind:this={copy}>
			<p id="blade-total">You counted all {meadow.blades.length} blades of grass.</p>
			<h2 id="life-question">Was it a <em>good</em> life?</h2>
			<a href="/philosophy#good-life">Why I ask <span aria-hidden="true">→</span></a>
		</div>
	</div>
	<button type="button" aria-label="Back to the grass" onclick={dismiss}>
		<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
			<path d="M4 4L20 20M20 4L4 20" stroke="currentColor" stroke-width="1.5" />
		</svg>
	</button>
</dialog>

<style>
	:global(html:has(.meadow-sky[open])) { overflow: hidden; }
	dialog {
		position: fixed;
		inset: 0;
		z-index: 2;
		width: 100%;
		height: 100%;
		height: 100dvh;
		max-width: none;
		max-height: none;
		margin: 0;
		border: 0;
		padding: 0;
		background: #0c1a2c;
		color: #f7f4ec;
		cursor: auto;
	}
	dialog[open] { display: grid; place-items: center; }
	dialog:focus { outline: none; }
	dialog::backdrop { background: transparent; }
	canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
	.story { position: relative; padding: 0.5rem 1rem 5.5rem; text-align: center; }
	.planet {
		width: min(92vw, 60vh, 38rem);
		width: min(92vw, 60dvh, 38rem);
		aspect-ratio: 9 / 5;
		margin: 0 auto;
	}
	/* The night closes softly behind the words; no star is set there. */
	.copy { padding: 0.5rem 1.5rem; background: radial-gradient(closest-side, #0c1a2ce6 55%, transparent); }
	p { font-size: clamp(1rem, 1.6vw, 1.25rem); color: #f3e7c3; }
	h2 {
		margin: 0.35rem 0 1rem;
		font: 400 clamp(2.25rem, min(7vw, 12vh), 5rem) / 1.1 var(--font-display);
		letter-spacing: -0.045em;
		text-wrap: balance;
	}
	em { color: #ffdc8c; text-shadow: 0 0 0.5em rgb(240 185 84 / 0.45); }
	/* Outranks the homepage's own link styles, which reach in here. */
	.story .copy a {
		display: inline-block;
		padding: 0.65rem;
		color: #f7f4ec;
		text-decoration: underline 1px #f0b954;
		text-underline-offset: 0.35em;
	}
	.story .copy a:hover { color: #ffdc8c; }
	button { position: absolute; top: 1rem; right: 1rem; padding: 12px; color: #93c6dc; }
	button:hover { color: #f7f4ec; }
	@media (prefers-reduced-motion: no-preference) {
		dialog[open] { animation: appear 900ms ease-out; }
		p, h2, a { animation: surface 1.4s var(--ease-out) both; }
		p { animation-delay: 3.3s; }
		h2 { animation-delay: 4.4s; }
		em { animation: warm 1.8s 5.3s ease-out both; }
		a { animation-delay: 6s; }
		/* Reached by keyboard before its turn, the link shows at once. */
		a:focus-visible { animation: none; }
	}
	@keyframes appear { from { opacity: 0; } }
	@keyframes surface { from { opacity: 0; transform: translateY(10px); } }
	@keyframes warm { from { color: #f7f4ec; text-shadow: 0 0 0.5em transparent; } }
</style>

// Homepage ink. A worker paints Cajal's pyramidal cell, warped so its soma and five axon
// dots land on the live layout. Signals are drawn on a transparent overlay as fronts of
// darker, thicker ink travelling along the fibres by their distance from the soma (no
// light, no blur), shaped like a calcium transient: a fast rise, then a slow fade. Paths you
// use thicken over visits, and the thickness persists, so the drawing remembers.
// The outer fibres live on the overlay too, where a slow current sways them (held still at
// the soma and the essay dots) and the pointer stirs a ripple through them. All of it rests
// while the art is off screen or the tab hidden, and under prefers-reduced-motion.
// It is alive from the start: on arrival the cell grows out from the soma, it fires on its
// own every few seconds, each essay's branch sprouts spines as it is read (and keeps them),
// and the paper (set site-wide in +layout.svelte) warms and cools with the time of day.

import {
	ALL,
	clearPaper,
	dotPieces,
	drawWaves,
	fibreGroups,
	fillDots,
	inkColors,
	pieces,
	RIPPLE,
	strokePieces,
	swayPoints,
	type FibreGroup,
	type Pieces,
	type Wave
} from './ink';
import { drawSpines, spineCount, spineSites, type Spine } from './living';
import './ink.css'; // loading states: phone placeholder, desktop fade-in
import type { PlateMeta, PlatePainted, PlateRequest, PlateWarp } from './plate.worker';
// Content-hashed asset URL, so the ~320 KB trace is cached immutably.
import traceUrl from './trace.json?url';

type Pt = [number, number];
// Plate px (1586×992): the main soma; must match SOMA in scripts/build-cajal-trace.py.
const SOMA: Pt = [425, 672];
// Plate frame anchors (fractions), every 1/8 along each edge, pinned to the viewport frame:
// fewer let the plate's edge bow inward between anchors and leave a bare strip.
const FRAME = Array.from({ length: 8 }, (_, i) => i / 8).flatMap((f) => [
	[f, 0],
	[1, f],
	[1 - f, 1],
	[0, 1 - f]
]);
// The phone masthead fits the name into the upper left of this plate window.
const PHONE_CROP = { x0: 0, x1: 0.64, y0: 0.12, y1: 0.86 };
const V_SIGNAL = 0.9; // plate px per ms: an essay's signal reaches the soma in under a second
const V_IDLE = 0.45;
const V_RINGS = 0.18; // slow enough that the soma's contour rings darken one after another
const FRAME_MS = 40; // the overlay steps at ~24 fps, like drawn animation on twos
const GROW_MS = 2400; // on arrival the cell grows out from the soma across the paper
const FADE_MS = 700; // ...then the static plate fades in under the finished drawing
const STORE = 'ink-paths';
const HALF_LIFE = 21 * 864e5; // learned paths fade over weeks

/**
 * Mounts the art behind `home`. Essays are `[data-essay]` in order, each with a `[data-title]`
 * the axon dot sits beside (level with its first line); `[data-intro]` is the bio block;
 * `[data-text]` blocks are kept clear of ink; `related[i]` lists the essays a signal from
 * essay i travels on to.
 */
export function mountInk({
	home,
	base,
	overlay,
	related
}: {
	home: HTMLElement;
	base: HTMLCanvasElement;
	overlay: HTMLCanvasElement;
	related: number[][];
}) {
	const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
	const phoneQuery = window.matchMedia('(max-width: 760px)'); // as in ink.css and +page.svelte
	let reduce = motionQuery.matches;
	const essays = [...home.querySelectorAll<HTMLElement>('[data-essay]')];
	const octx = overlay.getContext('2d')!;
	const [branches, pulses] = home.querySelectorAll<HTMLCanvasElement>('canvas.branches');
	const branchScale = 0.6;
	let branchPlate: PlatePainted | undefined;
	let branchId = 0;
	const worker = new Worker(new URL('./plate.worker.ts', import.meta.url), { type: 'module' });
	let meta: PlateMeta | undefined;
	let groups: FibreGroup[] = [];
	let colors: string[] = [];
	let xy: Float32Array = new Float32Array(0),
		dotXY: Float32Array = new Float32Array(0);
	// Where everything is drawn this frame: xy and dotXY, with the swaying points moved.
	let live: Float32Array = new Float32Array(0),
		liveDots: Float32Array = new Float32Array(0);
	let movers = new Uint32Array(0),
		dotMovers = new Uint32Array(0);
	let swayPieces: Pieces = new Map(),
		swayDots: Pieces = new Map(),
		allPieces: Pieces = new Map(),
		allDots: Pieces = new Map();
	// Arrival growth: when it began (0: not growing), and the farthest fibre from the soma.
	let growFrom = 0,
		maxD = 0,
		firstPlate = true;
	let spines: Spine[][] = [],
		born: number[][] = [];
	// The plate on the base canvas leaves the swaying fibres to the overlay.
	let baseSway = false;
	const pointer = { x: 0, y: 0, t: -Infinity };
	const visiblePlates = new Set<Element>();
	let phone = false;
	let halo: number[][] = [];
	let paintId = 0,
		w = 0,
		h = 0,
		dpr = 1,
		k = 1,
		size = '',
		raf = 0,
		last = 0,
		drawn = 0,
		hovered = -1,
		idle = 0,
		repaint = 0,
		resize = 0,
		calm = 0,
		feather = 0;
	let waves: Wave[] = [];
	let timers: number[] = [];
	let lastPaint: Omit<Extract<PlateRequest, { type: 'paint' }>, 'id' | 'boost'> | undefined;
	const lit = essays.map(() => 0);
	const litShown = essays.map(() => '');
	const showLit = (i: number) => {
		const shown = lit[i].toFixed(3);
		if (shown !== litShown[i]) essays[i].style.setProperty('--lit', (litShown[i] = shown));
	};

	// Learned path strength per essay, decayed by time since the last visit.
	const learned = (() => {
		try {
			const s: { w: number[]; t: number } = JSON.parse(localStorage.getItem(STORE) ?? '');
			const f = 0.5 ** ((Date.now() - s.t) / HALF_LIFE);
			return essays.map((_, i) => (s.w[i] ?? 0) * f);
		} catch {
			return essays.map(() => 0);
		}
	})();
	const boost = () => [...learned.map((v) => 1 + 0.45 * v), 1];
	const post = (m: PlateRequest) => worker.postMessage(m);
	const paint = () => lastPaint && post({
		...lastPaint, id: ++paintId, boost: phone ? boost().map((v) => v * 1.3) : boost()
	});
	const strengthen = (i: number, amount: number) => {
		learned[i] = Math.min(1, learned[i] + amount);
		localStorage.setItem(STORE, JSON.stringify({ w: learned, t: Date.now() }));
		clearTimeout(repaint);
		repaint = window.setTimeout(paint, 1500);
	};

	/** Measures the page (reads only) and asks the worker for a plate that fits it. */
	const layout = () => {
		if (!meta) return;
		const { W, H, plateDots } = meta;
		dpr = window.devicePixelRatio || 1;
		w = home.clientWidth;
		phone = phoneQuery.matches;
		const box = home.getBoundingClientRect();
		const targets = (origin: DOMRect) => essays.map((el) => {
			const title = el.querySelector<HTMLElement>('[data-title]')!;
			const r = title.getBoundingClientRect();
			const line = parseFloat(getComputedStyle(title).lineHeight);
			return [r.left - origin.left - 20, r.top + line / 2 - origin.top] as Pt;
		});
		let warp: PlateWarp;
		const boxOrigin = phone ? base.getBoundingClientRect() : box;
		if (phone) {
			w = base.clientWidth;
			h = base.clientHeight;
			const cw = (PHONE_CROP.x1 - PHONE_CROP.x0) * W;
			const ch = (PHONE_CROP.y1 - PHONE_CROP.y0) * H;
			k = Math.min(w / cw, h / ch);
			warp = {
				x0: PHONE_CROP.x0 * W - (w / k - cw) / 2,
				y0: PHONE_CROP.y0 * H - (h / k - ch) / 2
			};
		} else {
			h = home.clientHeight;
			const intro = home.querySelector('[data-intro]')!.getBoundingClientRect();
			const dots = targets(box);
			const dx = Math.min(...dots.map((d) => d[0]));
			const il = intro.left - box.left;
			const soma: Pt = [
				il + (dx - il) * 0.39,
				// At least one dendrite length (~125 plate px) below the bio, so the tree clears the links.
				Math.min(h * 0.85, Math.max(intro.bottom - box.top + (125 * h) / H, h * 0.678))
			];
			// The plate's empty zones beside the trunk are pinned just outside the real bio, so
			// the ink flows around the words. The bio zone is pinned on its whole bottom edge:
			// pinning only its right end let the left river rise under the last lines, where the
			// halo then visibly cut the fibres.
			const ir = intro.right - box.left + 24;
			const ib = intro.bottom - box.top + 28;
			const zones = [
				[0.06, 0.06, il - 8, intro.top - box.top],
				[0.36, 0.06, ir, intro.top - box.top],
				[0.06, 0.47, il - 8, ib],
				[0.2, 0.49, (il + ir) / 2, ib],
				[0.36, 0.5, ir, ib]
			];
			k = h / H;
			warp = {
				src: [
					SOMA,
					...plateDots,
					...FRAME.map(([fx, fy]) => [fx * W, fy * H]),
					...zones.map(([fx, fy]) => [fx * W, fy * H])
				],
				dst: [
					soma,
					...dots,
					...FRAME.map(([fx, fy]) => [fx * w, fy * h]),
					...zones.map(([, , x, y]) => [x, y])
				],
				cells: [[...SOMA, 90], ...plateDots.map(([x, y]) => [x - 46, y, 60])]
			};
		}
		halo = [];
		for (const el of home.querySelectorAll('[data-text]')) {
			const range = document.createRange();
			range.selectNodeContents(el);
			for (const r of range.getClientRects())
				if (r.width > 0 && r.top < boxOrigin.bottom)
					halo.push([r.left - boxOrigin.left, r.top - boxOrigin.top, r.width, r.height]);
		}
		feather = phone ? 48 : 0;
		lastPaint = {
			type: 'paint',
			w,
			h,
			dpr,
			k,
			warp,
			feather,
			halo,
			sway: !reduce,
			terminals: !phone
		};
		paint();
		branchPlate = undefined;
		branchId = phone ? -paintId : 0;
		if (phone) {
			const rect = branches.getBoundingClientRect();
			const dots = targets(rect);
			post({
				...lastPaint, id: branchId, w: rect.width, h: rect.height, k: branchScale,
				terminals: true, sway: false, halo: [], feather: 0, boost: boost(),
				warp: {
					src: [...plateDots, ...plateDots.map(([x, y]) => [x - 210, y])],
					dst: [...dots, ...dots.map(([, y]) => [0, y])],
					cells: []
				}
			});
		}
	};

	const onMeta = (m: PlateMeta) => {
		meta = m;
		colors = inkColors(m.pal);
		groups = fibreGroups(m);
		movers = Uint32Array.from(m.sway.keys()).filter((i) => m.sway[i] > 0);
		dotMovers = Uint32Array.from(m.dotSway.keys()).filter((j) => m.dotSway[j] > 0);
		swayDots = dotPieces(m, (j) => m.dotSway[j] > 0);
		maxD = m.d.reduce((a, v) => Math.max(a, v), 0);
		spines = spineSites(m, m.termD);
		born = spines.map((_, e) => Array.from({ length: spineCount(learned[e]) }, () => -Infinity));
		layout();
	};

	worker.addEventListener('message', (e: MessageEvent<PlateMeta | PlatePainted>) => {
		const m = e.data;
		if (m.type === 'meta') return onMeta(m);
		if (m.id === branchId) {
			branches.width = pulses.width = m.bitmap.width;
			branches.height = pulses.height = m.bitmap.height;
			branches.getContext('bitmaprenderer')!.transferFromImageBitmap(m.bitmap);
			branchPlate = m;
			return;
		}
		if (m.id !== paintId) return m.bitmap.close(); // a newer layout is already on its way
		// transferFromImageBitmap leaves the canvas size alone; match it so the plate stays 1:1.
		base.width = overlay.width = m.bitmap.width;
		base.height = overlay.height = m.bitmap.height;
		base.getContext('bitmaprenderer')!.transferFromImageBitmap(m.bitmap);
		// The first plate on a desktop grows in on the overlay; the base shows once it is grown.
		if (firstPlate && !reduce && !phone && visible()) growFrom = performance.now();
		firstPlate = false;
		overlay.dataset.painted = '';
		if (!growFrom) base.dataset.painted = '';
		xy = m.xy;
		dotXY = m.dotXY;
		live = xy.slice();
		liveDots = dotXY.slice();
		baseSway = lastPaint!.sway && movers.length > 0;
		swayPieces = baseSway ? pieces(meta!, k, boost(), (i) => meta!.sway[i] > 0) : new Map();
		if (growFrom) {
			allPieces = pieces(meta!, k, boost(), () => true);
			allDots = dotPieces(meta!, () => true);
		}
		drawOverlay(performance.now());
		resume();
	});

	/** Whether the art can be seen: on screen and in a visible tab. */
	const visible = () => visiblePlates.size > 0 && !document.hidden;

	/** Starts the frame loop if idle; it stops itself once nothing is moving. */
	const wake = () => {
		if (raf || reduce) return;
		clearTimeout(calm);
		raf = requestAnimationFrame(frame);
	};

	/** Stops all canvas work, keeping the overlay as last drawn; titles still fade. */
	const suspend = () => {
		cancelAnimationFrame(raf);
		raf = 0;
		clearTimeout(calm);
		clearTimeout(idle);
		idle = 0;
		wake();
	};

	/** Picks the canvas work back up: spontaneous firing and the current. */
	const resume = () => {
		if (reduce || !visible() || !live.length) return;
		// The first spontaneous pulse comes soon after the cell has grown.
		const first = growFrom ? growFrom + GROW_MS + 1500 - performance.now() : 1500;
		if (!idle) idle = window.setTimeout(tick, first);
		wake();
	};

	// Spontaneous activity: the cell fires every 5–9 s, scheduled off the frame loop.
	function tick() {
		idle = window.setTimeout(tick, 5000 + Math.random() * 4000);
		waves.push({
			groups: [ALL],
			t0: performance.now(),
			v: V_IDLE,
			inward: false,
			D: 0,
			maxD: 900,
			strength: 0.6,
			hover: false
		});
		wake();
	}

	/** Essay i fires: its signal runs back to the soma, the rings darken, then it travels out to the related essays. */
	const fire = (i: number) => {
		cancel();
		const now = performance.now();
		const termD = meta!.termD;
		lit[i] = 1;
		strengthen(i, 0.05);
		waves.push({
			groups: [i],
			t0: now,
			v: V_SIGNAL,
			inward: true,
			D: termD[i],
			maxD: termD[i],
			strength: 1,
			hover: true
		});
		timers.push(
			window.setTimeout(() => {
				const t0 = performance.now();
				waves.push({
					groups: [ALL],
					t0,
					v: V_RINGS,
					inward: false,
					D: 0,
					maxD: 110,
					strength: 0.9,
					hover: true
				});
				for (const r of related[i]) {
					waves.push({
						groups: [r],
						t0,
						v: V_SIGNAL,
						inward: false,
						D: 0,
						maxD: termD[r],
						strength: 0.55 + 0.45 * learned[r],
						hover: true
					});
					timers.push(window.setTimeout(() => (lit[r] = 1), termD[r] / V_SIGNAL));
					strengthen(r, 0.02);
				}
				wake();
			}, termD[i] / V_SIGNAL)
		);
		wake();
	};

	/** Leaving an essay fades its signal out at once rather than letting it play on. */
	const cancel = () => {
		for (const id of timers) clearTimeout(id);
		timers = [];
		const now = performance.now();
		for (const wv of waves) if (wv.hover && wv.fadeAt === undefined) wv.fadeAt = now;
	};

	function frame(now: number) {
		raf = 0;
		const dt = Math.min(now - (last || now), 100);
		last = now;
		const decay = Math.exp(-dt / 1100);
		let fading = false;
		lit.forEach((v, i) => {
			lit[i] = i === hovered ? 1 : v * decay < 0.01 ? 0 : v * decay;
			if (lit[i] > 0 && i !== hovered) fading = true;
			showLit(i);
		});
		const run = visible() && live.length > 0;
		const busy =
			run && (waves.length > 0 || growFrom > 0 || (baseSway && now - pointer.t < 3 * RIPPLE.fade));
		if (run && (now - drawn >= FRAME_MS || !(busy || fading))) {
			drawn = now;
			drawOverlay(now);
		}
		// Growth, signals and ripples run on animation frames; the slow current alone is stepped
		// by a timer at the same rate, as a standing animation-frame loop keeps the compositor
		// busy even between steps.
		if (fading || busy) raf = requestAnimationFrame(frame);
		else if (run && baseSway) calm = window.setTimeout(wake, FRAME_MS);
	}

	/** How far along the fibres (plate px) the arriving ink has grown, or Infinity once grown. */
	const growFront = (now: number) => {
		if (!growFrom) return Infinity;
		const u = (now - growFrom) / GROW_MS;
		if (u >= 1) base.dataset.painted = ''; // fades in under the finished drawing
		if (u >= 1 + FADE_MS / GROW_MS) return (growFrom = 0), Infinity;
		return (maxD * (1 - Math.cos(Math.PI * Math.min(u, 1)))) / 2;
	};

	/**
	 * Redraws the overlay: while the cell grows in, all of it out to the growth front; then the
	 * swaying fibres where the current has carried them (at rest under reduced motion). Then the
	 * learned spines and the travelling signal fronts; text halos and phone feather as the plate.
	 */
	const drawOverlay = (now: number) => {
		const m = meta!;
		const front = growFront(now);
		octx.setTransform(dpr, 0, 0, dpr, 0, 0);
		octx.clearRect(0, 0, w, h);
		if (baseSway && !reduce) {
			swayPoints(xy, live, movers, m.sway, k, now, pointer);
			swayPoints(dotXY, liveDots, dotMovers, m.dotSway, k, now, pointer);
		}
		octx.globalCompositeOperation = 'darken';
		if (front < Infinity) {
			strokePieces(octx, colors, allPieces, live, (i) => m.d[i] <= front);
			fillDots(octx, colors, allDots, m.dots, liveDots, k, (j) => m.dots[j * 7 + 5] <= front);
		} else if (baseSway) {
			strokePieces(octx, colors, swayPieces, live);
			fillDots(octx, colors, swayDots, m.dots, liveDots, k);
		}
		drawSpines(
			octx,
			colors,
			spines,
			born,
			learned,
			live,
			k,
			now,
			reduce,
			(seg) => m.d[seg] <= front
		);
		if (waves.length && branchPlate && visiblePlates.has(branches)) {
			const ctx = pulses.getContext('2d')!;
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.clearRect(0, 0, pulses.width / dpr, pulses.height / dpr);
			drawWaves(ctx, colors, m, groups, waves, now, branchScale, branchPlate.xy, branchPlate.dotXY, true);
		}
		if (waves.length)
			waves = drawWaves(octx, colors, m, groups, waves, now, k, live, liveDots, !phone);
		clearPaper(octx, w, h, halo, feather);
	};

	// The pointer stirs the swaying fibres.
	const stir = (e: PointerEvent) => {
		if (reduce) return;
		const r = overlay.getBoundingClientRect();
		pointer.x = e.clientX - r.left;
		pointer.y = e.clientY - r.top;
		pointer.t = performance.now();
		wake();
	};
	home.addEventListener('pointermove', stir, { passive: true });
	const onVisibility = () => (visible() ? resume() : suspend());
	document.addEventListener('visibilitychange', onVisibility);
	const io = new IntersectionObserver((entries) => {
		for (const entry of entries) {
			if (entry.isIntersecting) {
				visiblePlates.add(entry.target);
				if (entry.target === branches && !reduce && meta) {
					clearTimeout(idle);
					tick();
				}
			} else visiblePlates.delete(entry.target);
		}
		onVisibility();
	});
	io.observe(base);
	io.observe(branches);
	// Reduced motion switched on: everything stops and the plate is repainted whole; off: the
	// swaying fibres move back to the overlay and the art comes alive again (on repaint).
	const onMotion = () => {
		reduce = motionQuery.matches;
		if (branchPlate) pulses.width = branches.width;
		cancel();
		waves = [];
		suspend();
		growFrom = 0;
		base.dataset.painted = '';
		lit.forEach((_, i) => {
			lit[i] = i === hovered ? 1 : 0;
			showLit(i);
		});
		if (lastPaint) {
			lastPaint = { ...lastPaint, sway: !reduce };
			paint();
		}
	};
	motionQuery.addEventListener('change', onMotion);

	const ro = new ResizeObserver(() => {
		const next = `${home.clientWidth}x${home.clientHeight}`;
		if (next === size) return;
		size = next;
		clearTimeout(resize);
		resize = window.setTimeout(layout, 120);
	});
	// The trace is decoration: fetch it only once the text has painted (an idle callback asked
	// for inside a frame runs after that frame is drawn) so it never competes with first paint.
	let dead = false,
		startFrame = 0,
		startIdle = 0,
		startTimer = 0;
	const start = () => {
		if (dead) return;
		size = `${home.clientWidth}x${home.clientHeight}`;
		post({ type: 'load', url: traceUrl });
		ro.observe(home);
	};
	document.fonts.ready.then(() => {
		if (dead) return;
		startFrame = requestAnimationFrame(() => {
			if (typeof requestIdleCallback === 'function')
				startIdle = requestIdleCallback(start, { timeout: 1000 });
			else startTimer = window.setTimeout(start, 100);
		});
	});

	return {
		hover(i: number, on: boolean) {
			hovered = on ? i : -1;
			if (reduce) {
				lit[i] = on ? 1 : 0;
				showLit(i);
			} else if (on && meta) fire(i);
			else {
				cancel();
				wake(); // let the title fade out
			}
		},
		/** Following an essay link strengthens its path for next time. */
		visit(i: number) {
			strengthen(i, 0.2);
		},
		destroy() {
			dead = true;
			cancelAnimationFrame(raf);
			cancelAnimationFrame(startFrame);
			if (startIdle) cancelIdleCallback(startIdle);
			for (const id of [...timers, idle, repaint, resize, calm, startTimer]) clearTimeout(id);
			ro.disconnect();
			io.disconnect();
			home.removeEventListener('pointermove', stir);
			document.removeEventListener('visibilitychange', onVisibility);
			motionQuery.removeEventListener('change', onMotion);
			worker.terminate();
		}
	};
}

// Homepage ink. A worker paints Cajal's pyramidal cell, warped so its soma and five axon
// dots land on the live layout. Signals are drawn on a transparent overlay as fronts of
// darker, thicker ink travelling along the fibres by their distance from the soma (no
// light, no blur), shaped like a calcium transient: a fast rise, then a slow fade. Paths you
// use thicken over visits, and the thickness persists, so the drawing remembers.
// The outer fibres live on the overlay too, where a slow current sways them (held still at
// the soma and the essay dots) and the pointer stirs a ripple through them. All of it rests
// while the art is off screen or the tab hidden, and under prefers-reduced-motion.
// Loading the page is the cell growing (grow.ts): it sends out its branches, and each essay
// comes out of its dot once its branch has got there. Following an essay takes its branch
// along (nerve.ts). It fires on its own every few seconds, each essay's branch sprouts spines
// as it is read (and keeps them), and the paper (set site-wide in +layout.svelte) warms and
// cools with the time of day.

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
import {
	arrivalBirths,
	cutBranch,
	GAVE_UP,
	Growth,
	LATE,
	put,
	sincePaint,
	type Births
} from './grow';
import { fitFigure, fitPage, fitStrip, textBoxes } from './fit';
import { drawSpines, recall, remember, spineCount, spineSites, type Spine } from './living';
import { cellReady, type Cell } from './nerve';
import { SCALE, Strip } from './strip';
import './ink.css'; // loading states: phone placeholder, desktop fade-in
import type { PlateFailed, PlateMeta, PlatePainted, PlateRequest } from './plate.worker';
// Content-hashed asset URL, so the ~320 KB trace is cached immutably.
import traceUrl from './trace.json?url';

const V_SIGNAL = 0.9; // plate px per ms: an essay's signal reaches the soma in under a second
const V_IDLE = 0.45;
const V_RINGS = 0.18; // slow enough that the soma's contour rings darken one after another
const FRAME_MS = 40; // the overlay steps at ~24 fps, like drawn animation on twos
const QUIET = 7000; // ms before the cell first fires on its own
const SETTLE = 3500; // ms over which the current picks up in a still drawing

// The worker and what it decoded outlive the page, so coming back from an essay finds the
// cell ready; plates are numbered across visits.
let warm: { worker: Worker; meta?: PlateMeta } | undefined;
let plates = 0;

/**
 * Mounts the art behind `home`. Essays are `[data-essay]` in order, each with a `[data-title]`
 * the axon dot sits beside (level with its first line); `[data-intro]` is the bio block;
 * `[data-text]` blocks are kept clear of ink; `related[i]` lists the essays a signal from
 * essay i travels on to. If `home` has the class `arriving` the cell grows in, and an essay
 * gets the class `here` when its branch reaches it; the class goes once all of them have.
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
	const [branches, pulses] = home.querySelectorAll<HTMLCanvasElement>('canvas.branches');
	const [bctx, octx] = [base, overlay].map((c) => c.getContext('2d')!);
	const fresh = !warm;
	warm ??= {
		worker: new Worker(new URL('./plate.worker.ts', import.meta.url), { type: 'module' })
	};
	const { worker } = warm;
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
		swayDots: Pieces = new Map();
	let spines: Spine[][] = [],
		born: number[][] = [];
	// The base canvas leaves the swaying fibres to the overlay. They move by their own clock,
	// which stands still while the drawing does, so the current never jumps.
	let baseSway = false,
		tide = 0;
	let plate: ImageBitmap | undefined; // the painted still plate, until all of it is on `base`
	// The arrival: `waiting` until the cell grows (since `growFrom`, 0: it does not); `rest` is
	// its swaying fibres at rest.
	let waiting = home.classList.contains('arriving') && !reduce && !document.hidden,
		growth: Growth | undefined,
		births: Births | undefined,
		growFrom = 0,
		rest: HTMLCanvasElement | undefined;
	/** The essay whose branch nerve.ts is carrying, or -1. */
	let away = -1;
	let withdraw: (() => void) | undefined; // takes the cell back from nerve.ts
	if (!waiting) home.classList.remove('arriving');
	const pointer = { x: 0, y: 0, t: -Infinity };
	const visiblePlates = new Set<Element>();
	let phone = phoneQuery.matches;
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

	const learned = recall(essays.length);
	const boost = () => [...learned.map((v) => 1 + 0.45 * v), 1];
	/** The figure's lines are drawn a little heavier on phones. */
	const figureBoost = () => (phone ? boost().map((v) => v * 1.3) : boost());
	const post = (m: PlateRequest) => worker.postMessage(m);
	const paint = () =>
		lastPaint && post({ ...lastPaint, id: (paintId = ++plates), boost: figureBoost() });
	const strengthen = (i: number, amount: number) => {
		learned[i] = Math.min(1, learned[i] + amount);
		remember(learned);
		clearTimeout(repaint);
		repaint = window.setTimeout(paint, 1500);
	};

	/** Measures the page (reads only) and asks the worker for a plate that fits it. */
	const layout = () => {
		if (!meta) return;
		size = `${home.clientWidth}x${home.clientHeight}`;
		dpr = window.devicePixelRatio || 1;
		phone = phoneQuery.matches;
		const fit = phone ? fitFigure(meta, base) : fitPage(meta, home, essays);
		({ w, h, k } = fit);
		halo = textBoxes(home, base);
		feather = phone ? 48 : 0;
		lastPaint = { type: 'paint', ...fit, dpr, feather, halo, sway: !reduce, terminals: !phone };
		paint();
		strip.id = 0;
		if (phone)
			post({
				...lastPaint,
				...fitStrip(meta, branches, essays, SCALE),
				id: (strip.id = ++plates),
				terminals: true,
				sway: false,
				halo: [],
				feather: 0,
				boost: boost()
			});
	};

	const onMeta = (m: PlateMeta) => {
		meta = warm!.meta = m;
		colors = inkColors(m.pal);
		groups = fibreGroups(m);
		movers = Uint32Array.from(m.sway.keys()).filter((i) => m.sway[i] > 0);
		dotMovers = Uint32Array.from(m.dotSway.keys()).filter((j) => m.dotSway[j] > 0);
		swayDots = dotPieces(m, (j) => m.dotSway[j] > 0);
		spines = spineSites(m, m.termD);
		born = spines.map((_, e) => Array.from({ length: spineCount(learned[e]) }, () => -Infinity));
		// The dots are placed beside the titles, so the words must be in their own font first.
		if (document.fonts.status === 'loaded') layout();
		else document.fonts.ready.then(() => dead || layout());
	};

	const strip = new Strip(branches, pulses, waiting, () => {
		if (!phone) return;
		home.classList.remove('arriving');
		withdraw ??= cellReady(cell);
	});

	/** The whole cell is drawn: nothing is growing or away any more. */
	const settle = () => {
		growth = births = rest = undefined;
		growFrom = 0;
		away = -1;
		if (plate) put(bctx, plate), plate.close();
		plate = undefined;
		if (!phone) {
			setTimeout(() => home.classList.remove('arriving'), 400); // the last essay is still coming out
			withdraw ??= cellReady(cell);
		}
		drawOverlay();
		clearTimeout(idle);
		idle = 0;
		resume();
	};
	/** Any scroll, key or press: everything is simply there. */
	const finish = () => {
		if (!waiting && !growFrom) return;
		waiting = false;
		born = born.map((list) => list.map(() => -Infinity));
		if (growFrom) settle();
		if (!phone) home.classList.remove('arriving');
	};

	/** The cell starts to grow, unless the essays have had to come out without it. */
	const arrive = () => {
		const since = sincePaint();
		births = arrivalBirths(meta!.fibres, meta!.w.length, since);
		if (since > GAVE_UP) home.classList.remove('arriving');
		else if (since > LATE) for (const li of essays) li.classList.add('here');
		waiting = false;
		growFrom = performance.now();
		born = born.map((list, e) =>
			list.map((_, n) => growFrom + births!.pts[spines[e][n].seg] + 250)
		);
	};

	const onPlate = (m: PlatePainted) => {
		base.width = overlay.width = m.bitmap.width;
		base.height = overlay.height = m.bitmap.height;
		plate?.close();
		plate = m.bitmap;
		xy = m.xy;
		dotXY = m.dotXY;
		live = xy.slice();
		liveDots = dotXY.slice();
		baseSway = lastPaint!.sway && movers.length > 0;
		swayPieces = baseSway ? pieces(meta!, k, figureBoost(), (i) => meta!.sway[i] > 0) : new Map();
		if (waiting) arrive();
		if (births) {
			rest = document.createElement('canvas');
			rest.width = base.width;
			rest.height = base.height;
			drawSway(rest.getContext('2d')!, xy, dotXY);
			growth = new Growth(meta!, { w, h, dpr, k }, figureBoost(), xy, dotXY, births, !phone);
			wake();
		} else {
			put(bctx, plate);
			// A branch on its way back from its essay is let go of again before anything shows.
			if (!phone) withdraw ??= cellReady(cell);
			if (away < 0 || phone) plate.close(), (plate = undefined);
			drawOverlay();
			resume();
		}
		base.dataset.painted = overlay.dataset.painted = '';
	};

	const onMessage = (e: MessageEvent<PlateMeta | PlatePainted | PlateFailed>) => {
		const m = e.data;
		if (m.type === 'failed') return onFail();
		if (m.type === 'meta') return onMeta(m);
		if (m.id === paintId) onPlate(m);
		else if (m.id === strip.id) strip.take(m, meta!, boost(), dpr);
		else m.bitmap.close(); // a newer layout is already on its way
	};
	/** No plate is coming: the page is complete without it. */
	const onFail = () => {
		warm?.worker.terminate();
		warm = undefined;
		home.classList.remove('arriving');
	};
	worker.addEventListener('message', onMessage);
	worker.addEventListener('error', onFail);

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
		if (!idle) idle = window.setTimeout(tick, QUIET);
		wake();
	};

	// Spontaneous activity: the cell fires every 5–9 s, scheduled off the frame loop.
	function tick() {
		idle = window.setTimeout(tick, 5000 + Math.random() * 4000);
		if (growFrom || strip.growing || away >= 0) return;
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
		if (growFrom) growOn(now);
		else if (away < 0) tide += dt;
		if (strip.growing) strip.step(now, colors, reached);
		const run = visible() && live.length > 0 && !growFrom;
		const busy = run && (waves.length > 0 || (baseSway && tide - pointer.t < 3 * RIPPLE.fade));
		if (run && (now - drawn >= FRAME_MS || !(busy || fading))) {
			drawn = now;
			drawOverlay();
		}
		// Growth, signals and ripples run on animation frames; the slow current alone is stepped by a
		// timer, as a standing animation-frame loop keeps the compositor busy even between steps.
		if (fading || busy || growFrom || strip.growing) wake();
		else if (run && baseSway) calm = window.setTimeout(wake, FRAME_MS);
	}

	/** Lets out each essay whose branch has got to its dot. */
	const reached = (b: Births, ms: number) =>
		essays.forEach((li, i) => {
			if (ms > b.dots[meta!.term.indexOf(i)] + 60) li.classList.add('here');
		});

	/** One step of the arrival: what has grown, the tips at work, and the essays reached. */
	const growOn = (now: number) => {
		const ms = now - growFrom;
		if (!phone) reached(births!, ms);
		if (growth!.step(ms)) return settle();
		growth!.show(bctx, plate!);
		growth!.show(octx, rest!);
		octx.setTransform(dpr, 0, 0, dpr, 0, 0);
		growth!.tips(octx, colors, ms);
		drawSpines(octx, colors, spines, born, learned, xy, k, now, false);
		clearPaper(octx, w, h, halo, feather);
	};

	/** The branch missing from the figure (on phones it is the strip that misses it), or -1. */
	const gone = () => (phone ? -1 : away);

	/** Draws the swaying fibres with their points at `at` and `atDots`. */
	const drawSway = (ctx: CanvasRenderingContext2D, at: Float32Array, atDots: Float32Array) => {
		const { b, dots } = meta!;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.globalCompositeOperation = 'darken';
		strokePieces(ctx, colors, swayPieces, at, (i) => b[i] !== gone());
		fillDots(ctx, colors, swayDots, dots, atDots, k, (j) => dots[j * 7 + 6] !== gone());
	};

	/**
	 * Redraws the overlay: the swaying fibres where the current has carried them, the learned
	 * spines and the travelling signal fronts; text halos and phone feather as the plate. A
	 * branch that is away is left out.
	 */
	const drawOverlay = () => {
		const m = meta!,
			now = performance.now();
		octx.setTransform(dpr, 0, 0, dpr, 0, 0);
		octx.clearRect(0, 0, w, h);
		if (baseSway) {
			const u = Math.min(1, tide / SETTLE),
				gain = u * u * (3 - 2 * u);
			swayPoints(xy, live, movers, m.sway, k, tide, gain, pointer);
			swayPoints(dotXY, liveDots, dotMovers, m.dotSway, k, tide, gain, pointer);
			drawSway(octx, live, liveDots);
		}
		drawSpines(octx, colors, spines, born, learned, live, k, now, reduce);
		if (waves.length && strip.plate && visiblePlates.has(branches)) {
			const { xy, dotXY } = strip.plate;
			strip.clear();
			drawWaves(strip.over, colors, m, groups, waves, now, SCALE, xy, dotXY, true);
		}
		if (waves.length)
			waves = drawWaves(octx, colors, m, groups, waves, now, k, live, liveDots, !phone);
		clearPaper(octx, w, h, halo, feather);
	};

	const cell: Cell = {
		release(e) {
			const m = meta;
			if (!m || !live.length || (phone && !strip.plate)) return;
			if (growFrom) settle();
			if (strip.growing) strip.settle();
			cancel();
			waves = [];
			away = e;
			if (plate) born[e].fill(Infinity); // on its way back: its spines sprout once it is
			const look = { colors, boost: phone ? boost() : figureBoost(), dpr, k: phone ? SCALE : k };
			const branch = phone
				? cutBranch(m, e, look, strip.ctx, strip.plate!, strip.plate!)
				: cutBranch(m, e, look, bctx, { xy, dotXY }, { xy: live, dotXY: liveDots });
			drawOverlay();
			return branch;
		},
		rejoin() {
			if (away < 0) return;
			if (plate) born[away] = born[away].map((_, n) => performance.now() + n * 25);
			away = -1;
			if (phone) strip.settle();
			else if (plate) settle();
			else paint();
		}
	};

	// The pointer stirs the swaying fibres.
	const stir = (e: PointerEvent) => {
		if (reduce) return;
		const r = overlay.getBoundingClientRect();
		pointer.x = e.clientX - r.left;
		pointer.y = e.clientY - r.top;
		pointer.t = tide;
		wake();
	};
	const off = new AbortController(),
		{ signal } = off;
	home.addEventListener('pointermove', stir, { passive: true, signal });
	for (const type of ['pointerdown', 'keydown', 'wheel', 'touchmove', 'scroll'])
		addEventListener(type, finish, { passive: true, capture: true, signal });
	const onVisibility = () => (visible() ? resume() : suspend());
	document.addEventListener('visibilitychange', onVisibility, { signal });
	const io = new IntersectionObserver((entries) => {
		for (const { isIntersecting, target } of entries)
			if (isIntersecting) visiblePlates.add(target);
			else visiblePlates.delete(target);
		onVisibility();
	});
	io.observe(base);
	io.observe(branches);
	// The strip starts growing when its first essay is well on screen.
	const stripSeen = new IntersectionObserver(
		([entry]) => {
			if (entry.isIntersecting && phone && strip.seen()) wake();
		},
		{ rootMargin: '0px 0px -30% 0px' }
	);
	stripSeen.observe(branches);
	// Reduced motion switched on: everything stops and the plate is repainted whole; off: the
	// swaying fibres move back to the overlay and the art comes alive again (on repaint).
	const onMotion = () => {
		reduce = motionQuery.matches;
		cancel();
		waves = [];
		suspend();
		finish();
		strip.settle();
		lit.forEach((_, i) => {
			lit[i] = i === hovered ? 1 : 0;
			showLit(i);
		});
		if (lastPaint) {
			lastPaint = { ...lastPaint, sway: !reduce };
			paint();
		}
	};
	motionQuery.addEventListener('change', onMotion, { signal });

	const ro = new ResizeObserver(() => {
		if (!size || size === `${home.clientWidth}x${home.clientHeight}`) return;
		clearTimeout(resize);
		resize = window.setTimeout(layout, 120);
	});
	ro.observe(home);
	let dead = false;
	if (warm.meta) onMeta(warm.meta);
	else if (fresh) post({ type: 'load', url: traceUrl });

	return {
		hover(i: number, on: boolean) {
			hovered = on ? i : -1;
			if (reduce) {
				lit[i] = on ? 1 : 0;
				showLit(i);
			} else if (on && meta && !growFrom && away < 0) fire(i);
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
			for (const id of [...timers, idle, repaint, resize, calm]) clearTimeout(id);
			for (const watch of [off, ro, io, stripSeen])
				'abort' in watch ? watch.abort() : watch.disconnect();
			withdraw?.();
			worker.removeEventListener('message', onMessage);
			worker.removeEventListener('error', onFail);
			plate?.close();
			strip.plate?.bitmap.close();
		}
	};
}

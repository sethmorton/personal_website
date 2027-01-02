// Cajal's cell on the homepage: real ink by day (inkPlate.ts), a vector tree at night.

import { GROWN, RIPPLE, SWELL, type Births, type Moment } from './inkGl';
import { ALL, waveStrength, type Wave } from './inkSignal';
import { buildRealPlateDesktop, buildRealPlatePhone, loadRealPlate, PLUCKS } from './inkPlate';
import { growth, sincePaint, stripBirths, untilLanded } from './grow';
import { isNight, onLight, onTurn } from './daylight';
import { fitDrawing, fitStrip, somaOf, textBoxes, twigOf, type Fit } from './fit';
import { pluckedBy } from './pluck';
import { windSeed } from './flight';
import {
	recall,
	remember,
	SPROUT_MS,
	spineCount,
	spineInk,
	spineSites,
	type Spine
} from './living';
import { cellReady, noMargin, prepare, type Cell } from './nerve';
import { thePlate, theSurface, type Plate } from './surface';
import './ink.css';

const V_SIGNAL = 0.9; // plate px per ms: an essay's signal reaches the soma in under a second
const V_IDLE = 0.45;
const V_RINGS = 0.18; // slow enough that the soma's contour rings darken one after another
const V_BLOOM = 0.4; // ...and by day the charge opens through it in one breath
const CELL = 110; // plate px from its middle at which a signal hands over to the cell body
const KICK = 13; // plate px by which a signal throws its branch aside by day...
const FLINCH = 10; // ...and the whole cell in on itself when it arrives
const FRAME_MS = 33; // the slow current steps at 30 fps: every other frame of a 60 Hz screen
const QUIET = [1600, 7000]; // ms before the cell first fires on its own, by day and at night
const LAG = 1800; // ms by which the crown's breeze follows the clock of the grass below it
const SETTLE = 3500; // ms over which the current picks up in a still drawing
const SOAK = 500; // ms over which a learned path thickens
const STRIP = 0.6; // css px per plate px of a phone's branches beside its list
const UNSEEN = -GROWN;

/** Mounts the figure and phone strip; `related[i]` routes the signal from essay i. */
export function mountInk({
	home,
	figure,
	branches,
	related
}: {
	home: HTMLElement;
	figure: HTMLElement;
	branches: HTMLElement;
	related: number[][];
}) {
	const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
	const phoneQuery = window.matchMedia('(max-width: 760px)'); // as in ink.css and +page.svelte
	let reduce = motionQuery.matches;
	const essays = [...home.querySelectorAll<HTMLElement>('[data-essay]')];
	const main = theSurface('figure');
	const strip = () => theSurface('strip');
	let plate: Plate | undefined;
	let spines: Spine[][] = [],
		born: number[][] = [],
		sprouting = 0; // until when a spine may be growing
	// The current's clock stands still while the drawing does, so it never jumps.
	let tide = 0,
		sync = 0; // what to add to it for the clock the grass moves by
	// The arrival: `waiting` until the cell grows (since `growFrom`, 0: it does not), and the
	// same for the strip, which waits to be scrolled to.
	let waiting = home.classList.contains('arriving') && !reduce && !document.hidden && main.alive,
		births: Births | undefined,
		growFrom = 0;
	let stripWaiting = waiting,
		stripFrom = 0,
		stripDone = false; // as it is on its canvas, nothing moving
	let laid = false;
	// The light changing: the seed is on its way to a drawing that is still to grow.
	const seed = windSeed(home.querySelector('[data-flight] svg')!);
	let aloft = false,
		turned = false, // it has yet to fire for the first time
		shut = false, // the blossoms wait for their limbs
		shown = isNight(),
		fitted: Fit;
	/** The essay whose branch nerve.ts is carrying, or -1, and whether it is coming back. */
	let away = -1,
		coming = false;
	let withdraw: (() => void) | undefined; // takes the cell back from nerve.ts
	if (!waiting) home.classList.remove('arriving');
	const pointer = { x: 0, y: 0, t: -Infinity };
	const plucks = pluckedBy(PLUCKS);
	const visiblePlates = new Set<Element>();
	let phone = phoneQuery.matches;
	let size = '',
		raf = 0,
		last = 0,
		drawn = 0,
		hovered = -1,
		struck = -1, // the essay that fired last
		idle = 0,
		resize = 0,
		calm = 0,
		ahead = 0,
		dead = false;
	let waves: Wave[] = [];
	let timers: number[] = [];
	const lit = essays.map(() => 0);
	const litShown = essays.map(() => '');
	const showLit = (i: number) => {
		const shown = lit[i].toFixed(3);
		if (shown !== litShown[i]) essays[i].style.setProperty('--lit', (litShown[i] = shown));
	};

	const learned = recall(essays.length);
	const boost = [...learned.map((v) => 1 + 0.45 * v), 1];
	const strengthen = (i: number, amount: number) => {
		learned[i] = Math.min(1, learned[i] + amount);
		remember(learned);
		sprouting = performance.now() + 3 * SPROUT_MS;
	};
	/** Learned paths thicken gradually, as ink soaks in. */
	const soak = (dt: number) => {
		const step = 1 - Math.exp(-dt / SOAK);
		learned.forEach((v, i) => (boost[i] += (1 + 0.45 * v - boost[i]) * step));
	};

	/** The current and the pointer's ripple in it, as they are now. */
	const current = () => {
		const u = reduce ? 0 : Math.min(1, tide / SETTLE);
		const stir = Math.exp(-(tide - pointer.t) / RIPPLE.fade);
		return { gain: u * u * (3 - 2 * u), t: tide + sync, x: pointer.x, y: pointer.y, stir };
	};

	const draw = (now = performance.now(), showFigure = true) => {
		if (!laid) return;
		const { sheet, laid: at } = main;
		if (showFigure && now < sprouting) {
			const { meta } = plate!;
			main.ink('spines', spineInk(meta, spines, born, learned, at!.xy, sheet.k, now, reduce));
		}
		waves = waves.filter((wv) => waveStrength(wv, now, !sheet.night) > 0);
		const moment: Moment = {
			plucks: plucks.at(now),
			age: waiting || aloft ? UNSEEN : growFrom ? now - growFrom : GROWN,
			current: current(),
			waves,
			now,
			gone: phone ? -1 : away,
			full: 1
		};
		if (showFigure) {
			sheet.boost = phone ? boost.map((v) => v * 1.3) : boost;
			main.draw(moment);
		}
		const still = !waves.length && !stripFrom;
		if (!phone || !strip().laid || (still && stripDone)) return;
		strip().sheet.boost = boost;
		strip().draw({
			...moment,
			age: stripWaiting ? UNSEEN : stripFrom ? now - stripFrom : GROWN,
			current: { ...moment.current, gain: 0 },
			gone: away
		});
		stripDone = still;
	};

	/** Measures the page (reads only) and lays the cell out on it. */
	const layout = async () => {
		if (!plate || dead) return;
		size = `${home.clientWidth}x${home.clientHeight}`;
		phone = phoneQuery.matches;
		const { meta } = plate;
		const night = isNight();
		const fit = fitDrawing(meta, home, figure, essays, phone);
		if (seed.up && night !== shown) sow(night);
		else if (!phone && !growFrom && !aloft) open();
		shown = night;
		fitted = fit;
		const boxes = textBoxes(home, figure);
		if (phone) strip().put(branches);
		const beside = phone && fitStrip(meta, branches, essays, STRIP);
		const placed = await Promise.all([
			main.lay(plate, fit, boxes, true, (...xy) => {
				spines = spineSites(meta, night ? xy : undefined, fit.k);
				born = spines.map((list, e) => {
					const length = Math.min(list.length, spineCount(learned[e]));
					return Array.from({ length }, () => -Infinity);
				});
				if (waiting) arrive(xy, fit);
				else if (aloft) births = growth(meta, xy, fit, 0);
				return births;
			}),
			beside && strip().lay(plate, beside, [], false, (xy) => stripBirths(meta.fibres, xy))
		]);
		if (dead || !placed[0] || (phone && !placed[1])) return; // a newer layout is on its way
		main.realPlateMesh(
			night
				? undefined
				: () => (phone ? buildRealPlatePhone(figure) : buildRealPlateDesktop(home, figure, essays))
		);
		main.sheet.feather = phone ? 48 : 0;
		main.sheet.dots = !phone;
		laid = true;
		stripDone = false;
		sprouting = performance.now() + 5 * SPROUT_MS;
		draw();
		figure.dataset.painted ??= growFrom ? 'growing' : '';
		// The nerve takes a branch from what is whole: a phone's strip once it has grown.
		if (!growFrom && !(phone && stripWaiting)) ready();
		resume();
	};
	const ready = () => {
		withdraw ??= cellReady(cell);
		clearTimeout(ahead);
		if (!reduce && !matchMedia(noMargin).matches) ahead = window.setTimeout(prepare, 900);
	};

	const settle = () => {
		growFrom = 0;
		births = undefined;
		if (figure.dataset.painted === 'growing') figure.dataset.painted = 'grown';
		if (phone) watchStrip();
		else {
			open();
			setTimeout(() => home.classList.remove('arriving'), 400); // the last essay is still coming out
			ready();
		}
		draw();
		if (turned && !reduce) spark(1, V_SIGNAL);
		turned = false;
		clearTimeout(idle);
		idle = 0;
		if (hovered >= 0 && !reduce && laid && visible() && away < 0) fire(hovered);
		resume();
	};
	const settleStrip = () => {
		stripFrom = 0;
		stripWaiting = stripDone = false;
		home.classList.remove('arriving');
		open();
		if (laid) ready();
		draw();
	};
	const finish = () => {
		if (!waiting && !growFrom && !aloft) return;
		const turning = aloft;
		if (aloft) seed.stop();
		waiting = aloft = false;
		born = born.map((list) => list.map(() => -Infinity));
		if (growFrom || turning) settle();
		if (!phone) home.classList.remove('arriving');
	};

	/** The spines come out after the tips have passed. */
	const sprout = () => {
		born = born.map((list, e) =>
			list.map((_, n) => growFrom + births!.pts[spines[e][n].seg] + 250)
		);
	};
	/** The drawing, laid out at `xy`, starts to grow; a tree waits for its seed to land. */
	const arrive = (xy: Float32Array[], fit: Fit) => {
		const since = sincePaint();
		births = growth(plate!.meta, xy, fit, since);
		waiting = false;
		growFrom = performance.now() + (isNight() ? untilLanded(since) : 0);
		sprout();
	};

	/** The light has changed with a seed in the air: the new drawing is to grow out of it. */
	const sow = (night: boolean) => {
		aloft = turned = true;
		if (phone) stripWaiting = true;
		stripFrom = 0;
		if (!night) return;
		shut = true;
		for (const li of essays) li.classList.add('away');
	};
	const land = () => {
		seed.plant();
		aloft = false;
		if (!isNight()) [tide, pointer.t] = [0, -Infinity]; // the new cell takes up the wind from rest
		growFrom = performance.now();
		sprouting = growFrom + 5 * SPROUT_MS;
		sprout();
		if (phone) watchStrip();
		wake();
	};
	const open = () => {
		if (!shut) return;
		shut = false;
		for (const li of essays) li.classList.remove('away');
	};
	const onPage = ([x, y]: number[]): [number, number] => {
		const at = figure.getBoundingClientRect(),
			page = home.getBoundingClientRect();
		return [at.left - page.left + x, at.top - page.top + y];
	};
	const somaOnPage = () => onPage(main.activeRealPlate?.soma ?? somaOf(fitted));
	const endTurn = () => {
		seed.stop();
		finish();
	};

	const visible = () => visiblePlates.size > 0 && !document.hidden;

	const wake = () => {
		if (raf || reduce) return;
		clearTimeout(calm);
		raf = requestAnimationFrame(frame);
	};

	/** Stops all canvas work, keeping the canvases as last drawn; titles still fade. */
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
		if (reduce || !visible() || !laid) return;
		if (!tide) sync = performance.now() - LAG;
		if (!idle) idle = window.setTimeout(tick, QUIET[+isNight()]);
		wake();
	};

	// Spontaneous activity: every 5–9 s at night, 7–11 s by day, scheduled off the frame loop.
	function tick() {
		const night = isNight();
		idle = window.setTimeout(tick, (night ? 5000 : 7000) + Math.random() * 4000);
		if (growFrom || stripFrom || aloft || away >= 0) return;
		if (!night && (hovered >= 0 || waves.length)) return; // never over an essay's own signal
		spark(night ? 0.6 : 0.5, V_IDLE);
		wake();
	}
	const push = (wv: Omit<Wave, 't0'>) => waves.push({ t0: performance.now(), ...wv });
	const after = (ms: number, then: () => void) => timers.push(window.setTimeout(then, ms));
	const spark = (strength: number, v: number) =>
		push({ mask: ALL, v, inward: false, D: 900, strength, hover: false, kick: 1.5 * FLINCH });

	/** Essay i fires: its signal runs back to the soma, the rings darken, then it travels out to the related essays. */
	const fire = (i: number) => {
		cancel();
		const now = performance.now();
		const real = main.activeRealPlate,
			termD = real?.termD ?? plate!.meta.termD;
		if (real) for (const wv of waves) wv.fadeAt ??= now; // its own firing gives way
		lit[i] = 1;
		strengthen(i, 0.05);
		const side = i < struck ? -1 : 1; // the way the hand went down the list
		struck = i;
		const soma = real ? { v: V_BLOOM, D: 150, strength: 1 } : { v: V_RINGS, D: 110, strength: 0.9 };
		push({
			mask: 1 << i,
			v: V_SIGNAL,
			inward: true,
			D: termD[i],
			strength: 1,
			hover: true,
			kick: side * KICK
		});
		after((termD[i] - (real ? CELL : 0)) / V_SIGNAL, () => {
			push({ mask: ALL, inward: false, hover: true, kick: FLINCH, ...soma });
			for (const r of related[i]) {
				push({
					mask: 1 << r,
					v: V_SIGNAL,
					inward: false,
					D: termD[r],
					strength: 0.55 + 0.45 * learned[r],
					hover: true,
					kick: r < i ? KICK : -KICK // towards the essay it comes from
				});
				after(termD[r] / V_SIGNAL, () => (lit[r] = 1));
				strengthen(r, 0.02);
			}
			wake();
		});
		wake();
	};

	/** Release the held signal and cancel any waves it hasn't started. */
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
		if (growFrom) {
			const ms = now - growFrom;
			const real = main.activeRealPlate;
			if (!phone) reached(births!, ms, real?.arrivals);
			if (ms > Math.max(births!.end, real ? real.lastBirth + SWELL : 0)) return settle();
		} else if (away < 0) tide += dt;
		if (stripFrom) {
			const grown = strip().laid!.births!;
			reached(grown, now - stripFrom);
			if (now - stripFrom > grown.end) settleStrip();
		}
		soak(dt);
		// While a branch is away the rest of the cell keeps still.
		const run = visible() && laid && away < 0;
		const growing = growFrom > 0 || stripFrom > 0;
		const stirred = plucks.any || tide - pointer.t < 3 * RIPPLE.fade;
		const busy = run && (growing || waves.length > 0 || stirred);
		if (run && (busy || now - drawn >= FRAME_MS - 8)) {
			drawn = now;
			draw(now, visiblePlates.has(figure));
		}
		// Growth, signals and ripples run on animation frames; the slow current alone is stepped by a
		// timer, as a standing animation-frame loop keeps the compositor busy even between steps.
		if (fading || busy) wake();
		else if (run && main.alive && visiblePlates.has(figure))
			calm = window.setTimeout(wake, FRAME_MS - 10);
	}

	/** Opens the dot of each essay whose branch has got to it. */
	const reached = (b: Births, ms: number, arrivals?: number[]) =>
		essays.forEach((li, i) => {
			if (ms <= (arrivals?.[i] ?? b.dots[plate!.meta.term.indexOf(i)]) + 60) return;
			li.classList.add('here');
			if (shut) li.classList.remove('away');
		});

	const cell: Cell = {
		release(e, back) {
			const from = phone ? strip() : main;
			if (!laid || !from.laid || !from.alive) return;
			endTurn();
			if (stripWaiting || stripFrom) settleStrip();
			cancel();
			waves = [];
			away = e;
			coming = back;
			// On its way back it has no spines yet: they sprout once it is home.
			if (back) born[e] = born[e].map(() => Infinity);
			sprouting = performance.now() + 100;
			stripDone = false;
			draw();
			const { left, top } = from.canvas.getBoundingClientRect();
			const { laid: at, sheet } = from;
			const place = { ...sheet, x: left, y: top, feather: 0, dots: true };
			return { plate: plate!, essay: e, laid: at!, sheet: place, current: current() };
		},
		rejoin() {
			if (away < 0) return;
			if (coming) born[away] = born[away].map((_, n) => performance.now() + n * 25);
			sprouting = performance.now() + 3 * SPROUT_MS;
			away = -1;
			stripDone = false;
			draw();
			wake();
		}
	};

	const stir = (e: PointerEvent) => {
		if (reduce) return;
		const r = figure.getBoundingClientRect();
		const [x, y] = [e.clientX - r.left, e.clientY - r.top];
		if (!main.activeRealPlate) Object.assign(pointer, { x, y, t: tide });
		else if (!plucks.move(x, y)) return;
		wake();
	};
	const off = new AbortController(),
		{ signal } = off;
	home.addEventListener('pointermove', stir, { passive: true, signal });
	const onVisibility = () => (visible() ? resume() : suspend());
	document.addEventListener('visibilitychange', onVisibility, { signal });
	const io = new IntersectionObserver((entries) => {
		for (const { isIntersecting, target } of entries)
			if (isIntersecting) visiblePlates.add(target);
			else visiblePlates.delete(target);
		onVisibility();
	});
	io.observe(figure);
	io.observe(branches);
	// The strip starts growing when its first essay is well on screen.
	const stripSeen = new IntersectionObserver(
		([entry]) => {
			if (!entry.isIntersecting || aloft || !stripWaiting || !phone) return;
			if (!strip().laid) return void (stripWaiting = false);
			stripWaiting = false;
			stripFrom = performance.now();
			wake();
		},
		{ rootMargin: '0px 0px -30% 0px' }
	);
	stripSeen.observe(branches);
	const watchStrip = () => {
		stripSeen.unobserve(branches);
		stripSeen.observe(branches);
	};
	// Reduced motion switched on: everything stops, whole and at rest; off: it comes alive again.
	const onMotion = () => {
		reduce = motionQuery.matches;
		plucks.clear();
		cancel();
		waves = [];
		suspend();
		endTurn();
		settleStrip();
		lit.forEach((_, i) => {
			lit[i] = i === hovered ? 1 : 0;
			showLit(i);
		});
		resume();
	};
	motionQuery.addEventListener('change', onMotion, { signal });

	const ro = new ResizeObserver(() => {
		if (!size || size === `${home.clientWidth}x${home.clientHeight}`) return;
		if (seed.up) endTurn();
		clearTimeout(resize);
		resize = window.setTimeout(layout, 120);
	});
	ro.observe(home);
	onLight.add(layout);
	const stay = onTurn({
		async leave() {
			finish();
			if (reduce || !laid || !main.alive || away >= 0 || !visiblePlates.has(figure)) return;
			await seed.leave(shown ? onPage(twigOf(fitted)) : somaOnPage(), shown ? -1 : 1);
		},
		cross() {
			if (!aloft) return seed.stop();
			seed.sail(somaOnPage()).then((landed) => landed && land());
		},
		end: endTurn
	});

	main.put(figure);
	thePlate().then(
		(p) => {
			plate = p;
			layout();
		},
		() => home.classList.remove('arriving')
	);
	loadRealPlate().then((images) => {
		if (dead || !images) return;
		main.realPlateTextures(images.ink, images.meta);
		if (!shown && laid) layout();
		draw();
		wake();
	});

	return {
		hover(i: number, on: boolean) {
			hovered = on ? i : -1;
			if (reduce) {
				lit[i] = on ? 1 : 0;
				showLit(i);
			} else if (on && laid && !growFrom && !aloft && away < 0) fire(i);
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
			stay();
			dead = true;
			cancelAnimationFrame(raf);
			for (const id of [...timers, idle, resize, calm, ahead]) clearTimeout(id);
			off.abort();
			onLight.delete(layout);
			for (const watch of [ro, io, stripSeen]) watch.disconnect();
			withdraw?.();
		}
	};
}

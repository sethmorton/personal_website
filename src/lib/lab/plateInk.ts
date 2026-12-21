// All geometry is in plate coordinates. The paper underneath belongs to the page.
type Context = CanvasRenderingContext2D;
type Point = [x: number, y: number];
type Palette = { ink: string; blue: string; muted: string };
export type Fibre = {
	x: number;
	y: number;
	width: number;
	bead: number;
	dustX: number;
	dustY: number;
	r: number;
}[];

export function seeded(seed: number) {
	return () => {
		seed ^= seed << 13;
		seed ^= seed >>> 17;
		seed ^= seed << 5;
		return (seed >>> 0) / 4294967296;
	};
}

export function grain(ctx: Context, x: number, y: number, r: number) {
	ctx.beginPath();
	ctx.arc(x, y, r, 0, 2 * Math.PI);
	ctx.fill();
}

// Bake the nib's wander, pressure and varicosities once. A moving ink front must
// retrace the very same fibre, including the faint dry grains along its edges.
export function fibre(
	rand: () => number,
	steps: number,
	at: (t: number) => Point,
	root: number,
	tip = 0.32
): Fibre {
	const phase = rand() * 2 * Math.PI;
	let dx = 0, dy = 0;
	return Array.from({ length: steps + 1 }, (_, i) => {
		const t = i / steps;
		const [x, y] = at(t);
		const pressure = 0.87 + 0.16 * Math.sin(i / 3 + phase) + 0.28 * rand();
		const width = (root + (tip - root) * t) * pressure;
		const wobble = Math.min(1, i / 4, (steps - i) / 4);
		dx = 0.8 * dx + (rand() - 0.5) * 0.95;
		dy = 0.8 * dy + (rand() - 0.5) * 0.95;
		return {
			x: x + dx * wobble,
			y: y + dy * wobble,
			width,
			bead: rand() < 0.07 ? width * (0.65 + rand() * 0.55) : 0,
			dustX: (rand() - 0.5) * 4 * root,
			dustY: (rand() - 0.5) * 4 * root,
			r: (0.22 + rand() * 0.54) * Math.sqrt(root)
		};
	});
}

export function stroke(
	ctx: Context,
	line: Fibre,
	color: string,
	alpha: number,
	progress = 1
) {
	const end = Math.floor((line.length - 1) * Math.min(progress, 1));
	ctx.strokeStyle = ctx.fillStyle = color;
	for (let i = 1; i <= end; i++) {
		const a = line[i - 1], b = line[i];
		ctx.lineWidth = b.width;
		ctx.globalAlpha = alpha;
		ctx.beginPath();
		ctx.moveTo(a.x, a.y);
		ctx.lineTo(b.x, b.y);
		ctx.stroke();
		if (b.bead) grain(ctx, b.x, b.y, b.bead);
		ctx.globalAlpha = alpha * 0.55;
		grain(ctx, b.x + b.dustX, b.y + b.dustY, b.r);
	}
	ctx.globalAlpha = 1;
}

// One active frame advances by elapsed milliseconds; reduced motion completes
// the same step immediately. Only an unfinished drawing asks for another frame.
export function mountPlate(
	canvas: HTMLCanvasElement,
	width: number,
	height: number,
	draw: (ctx: Context, colors: Palette, elapsed: number) => boolean
) {
	const ctx = canvas.getContext('2d')!;
	const style = getComputedStyle(canvas);
	const colors = {
		blue: style.getPropertyValue('--blue').trim(),
		ink: style.getPropertyValue('--ink').trim(),
		muted: style.getPropertyValue('--muted').trim()
	};
	const motion = matchMedia('(prefers-reduced-motion: reduce)');
	let visible = false, raf = 0, last = 0, next = 0;
	let pixelsWide = 0, pixelsHigh = 0;
	function frame(now: number) {
		raf = 0;
		if (!motion.matches && last && now < next) {
			raf = requestAnimationFrame(frame);
			return;
		}
		ctx.clearRect(0, 0, width, height);
		const elapsed = motion.matches ? Infinity : last ? now - last : 0;
		if (draw(ctx, colors, elapsed) && !motion.matches) {
			next = (last ? Math.max(next, now - 20) : now) + 1000 / 24;
			last = now;
			raf = requestAnimationFrame(frame);
		} else last = 0;
	}
	function redraw() {
		if (motion.matches) {
			cancelAnimationFrame(raf);
			frame(performance.now());
		} else if (visible && !raf) raf = requestAnimationFrame(frame);
	}
	function resize() {
		const w = Math.round(canvas.clientWidth * devicePixelRatio);
		const h = Math.round(canvas.clientHeight * devicePixelRatio);
		if (w === pixelsWide && h === pixelsHigh) return;
		canvas.width = pixelsWide = w;
		canvas.height = pixelsHigh = h;
		ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
		ctx.lineCap = 'round';
		redraw();
	}
	const observer = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		if (visible) redraw();
		else {
			cancelAnimationFrame(raf);
			raf = last = 0;
		}
	});
	const size = new ResizeObserver(resize);
	observer.observe(canvas);
	size.observe(canvas);
	window.addEventListener('resize', resize);
	motion.addEventListener('change', redraw);
	resize();
	return {
		redraw,
		destroy() {
			observer.disconnect();
			size.disconnect();
			window.removeEventListener('resize', resize);
			motion.removeEventListener('change', redraw);
			cancelAnimationFrame(raf);
		}
	};
}

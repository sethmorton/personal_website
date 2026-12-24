// Phones: the cell's branches beside the essay list, below its figure. They grow in once they
// are scrolled to and ink each title as they reach it, then stay as painted, with the signals
// (inkNeurons.ts) drawn on a second canvas on top.

import { Growth, put, type Births } from './grow';
import type { Fibres } from './fibres';
import type { Flat } from './ink';
import type { PlatePainted } from './plate.worker';

export const SCALE = 0.6; // css px per plate px
const GROW_MS = 1100;

type Cell = Flat & { fibres: Fibres };

export class Strip {
	/** The plate asked for last, and the one that has come. */
	id = 0;
	plate: PlatePainted | undefined;
	readonly ctx: CanvasRenderingContext2D;
	readonly over: CanvasRenderingContext2D;
	private births: Births | undefined;
	private growth: Growth | undefined;
	private from = 0;

	constructor(
		readonly canvas: HTMLCanvasElement,
		over: HTMLCanvasElement,
		/** Whether it is to grow in when seen, rather than simply be there. */
		private waiting: boolean,
		/** Told whenever the whole strip has been drawn. */
		private whole: () => void
	) {
		this.ctx = canvas.getContext('2d')!;
		this.over = over.getContext('2d')!;
	}
	get growing() {
		return this.from > 0;
	}

	/** A plate has come: shows it, or as much of it as has grown. */
	take(plate: PlatePainted, cell: Cell, boost: number[], dpr: number) {
		this.plate?.bitmap.close();
		this.plate = plate;
		const { width, height } = plate.bitmap;
		this.canvas.width = this.over.canvas.width = width;
		this.canvas.height = this.over.canvas.height = height;
		this.over.setTransform(dpr, 0, 0, dpr, 0, 0);
		if (!this.waiting && !this.growing) return this.settle();
		// The strip is the crown alone: its fibres set out from where they enter it.
		const { reach } = cell.fibres,
			points = cell.w.length;
		let first = Infinity;
		for (let i = 0; i < points; i++) if (plate.xy[2 * i] > 0) first = Math.min(first, reach[i]);
		const last = reach.reduce((a, v) => Math.max(a, v), 0);
		const at = reach.map((r) => ((r - first) / (last - first)) * GROW_MS);
		this.births = { pts: at.subarray(0, points), dots: at.subarray(points) };
		const view = { w: width / dpr, h: height / dpr, dpr, k: SCALE };
		this.growth = new Growth(cell, view, boost, plate.xy, plate.dotXY, this.births, true);
	}

	/** It has been scrolled to: true if it now starts to grow. */
	seen() {
		if (!this.waiting) return false;
		this.waiting = false;
		if (this.plate) this.from = performance.now();
		return this.growing;
	}

	step(now: number, colors: string[], reached: (births: Births, ms: number) => void) {
		const ms = now - this.from;
		reached(this.births!, ms);
		if (this.growth!.step(ms)) return this.settle();
		this.growth!.show(this.ctx, this.plate!.bitmap);
		this.clear();
		this.growth!.tips(this.over, colors, ms);
	}

	/** All of it, now. */
	settle() {
		this.waiting = false;
		this.from = 0;
		this.growth = this.births = undefined;
		this.clear();
		if (!this.plate) return;
		put(this.ctx, this.plate.bitmap);
		this.whole();
	}

	/** Wipes what is drawn on top. */
	clear() {
		this.over.save();
		this.over.resetTransform();
		this.over.clearRect(0, 0, this.canvas.width, this.canvas.height);
		this.over.restore();
	}
}

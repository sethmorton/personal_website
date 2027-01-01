#!/usr/bin/env python3
"""Trace Cajal's giant pyramidal cell (1899, Wellcome L0040799) into the homepage ink plate.

    python3 scripts/build-cajal-trace.py    # any Python 3.10+ with numpy, opencv-python, Pillow

Reads static/teaser/plates/cajal.jpg; writes src/lib/lab/trace.json (the Packed format in
src/lib/lab/ink.ts), plus previews in .render-cache/cajal/. The phone placeholder comes from
build-cajal-plate.py.

The scan is cleaned (caption and the letters a-d erased), rotated so the apical tree
reaches for the essay column, thinned to centrelines and re-drawn as smooth variable-width
pen strokes. Thick parts (soma, trunk, dendrite roots) keep Cajal's own stipple as dots.
Tracing helpers live in scripts/centrelines.py.
"""
import json
import subprocess
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from centrelines import Skeleton, blur, dijkstra, disk, fill_pores, merge, prune, rdp, smooth, smoothstep, thin, tps

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / '.render-cache/cajal'
W, H, Q = 1586, 992, 10000
BG = [247, 245, 236]
# Plate ink colour per coverage step: paper, through Prussian blue, to indigo.
PAL = [[247, 245, 236], [224, 229, 226], [207, 218, 219], [190, 207, 212], [174, 196, 205],
       [157, 184, 197], [141, 173, 190], [125, 162, 182], [109, 151, 175], [93, 139, 167],
       [77, 128, 159], [62, 116, 151], [46, 105, 144], [30, 93, 136], [12, 82, 128],
       [4, 69, 117], [0, 53, 102]]
F = 3  # working raster: plate px * F
SOMA = (425, 672)  # plate px; must match SOMA in src/lib/lab/ink.ts
DOTS = [(961, 172), (961, 324), (961, 486), (961, 636), (961, 766)]  # essay terminals, spaced as the live page sets the titles
TERMINAL = (6.0, 0.94)  # essay dot radius (plate px) and ink
CLIP_X = 962  # nothing but the five terminal paths crosses this
CLEAR = 60  # plate px around each essay dot left to its terminal line alone
STIPPLE_R = 380  # plate px from the soma: farther thick parts are drawn as strokes
TUCK = 10.0  # plate px a stroke runs into a stippled limb while tapering out
EASE = 55  # plate px from its dot where each terminal line starts easing into it
PHONE_CROP = (0, 0.64, 0.12, 0.86)  # x0, x1, y0, y1; must match src/lib/lab/fit.ts

# Source scan (2632x3528 px).
SRC_SOMA = (1300, 1990)  # nucleus centre
CAPTION_Y = 3170
LETTERS = [(727, 2305, 772, 2390), (1703, 1805, 1753, 1900),  # d, b
           (1411, 2488, 1465, 2573), (1422, 2700, 1480, 2774)]  # a, c
# Degrees clockwise, plate px per scan px: turned so the apical crown already spans the essay
# dots' bearings from the soma, and the spline only has to draw it in, not shear it.
ROT, SCALE = 71.0, 0.33
# Main-cell tips (plate px before the crown is drawn in) that become the five essay terminals:
# each within a few degrees of its dot's bearing from the soma, reached from the left.
TIP_HINTS = [(904, 240), (945, 306), (979, 449), (927, 633), (834, 715)]
PORE = 120  # working px²: enclosed gaps up to this are stipple pores, filled before thinning
# Pre-spline plate polygon around the myelinated axon bar, collaterals and cut stump.
AXON_LOOP = np.array([
    [326, 796], [445, 805], [564, 663], [582, 668], [486, 804],
    [585, 806], [626, 696], [646, 696], [625, 815], [655, 846],
    [630, 855], [585, 840], [326, 836],
], np.int32)


def clean(g: np.ndarray) -> np.ndarray:
    """Scan grey -> ink darkness 0..1 with the caption, letters and paper grain removed."""
    paper = float(np.median(g))
    d = np.clip((paper - 14 - g) / (paper - 40), 0, 1)
    d[CAPTION_Y:] = 0
    ink = (cv2.GaussianBlur(d, (0, 0), 1.2) > 0.3).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(ink, connectivity=8)
    for x0, y0, x1, y1 in LETTERS:
        # A glyph is every component wholly inside its box; fibres crossing the box run out of it.
        for i in np.unique(lab[y0 - 12:y1 + 12, x0 - 12:x1 + 12]):
            sx, sy, sw, sh, _ = stats[i]
            if i and sx >= x0 - 12 and sy >= y0 - 12 and sx + sw <= x1 + 12 and sy + sh <= y1 + 12:
                d[cv2.dilate((lab == i).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0] = 0
    # Paper grain, the fold line and stray specks: anything not part of a sizeable ink body.
    body = cv2.dilate(ink, np.ones((7, 7), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(body, connectivity=8)
    keep = np.zeros(n, bool)
    keep[1:] = stats[1:, cv2.CC_STAT_AREA] > 900
    d[~keep[lab]] = 0
    return d


def compose(d: np.ndarray) -> np.ndarray:
    """Cleaned scan -> working-raster darkness, the soma on SOMA and the apical tree up-right."""
    t = np.radians(ROT)
    r = np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]]) * SCALE * F
    m = np.hstack([r, (np.array(SOMA) * F - r @ np.array(SRC_SOMA))[:, None]])
    return cv2.warpAffine(d, m, (W * F, H * F), flags=cv2.INTER_LINEAR)



SQRT2PI = float(np.sqrt(2 * np.pi))


def build() -> dict:
    g = cv2.imread(str(ROOT / 'static/teaser/plates/cajal.jpg'), cv2.IMREAD_GRAYSCALE).astype(np.float32)
    d = clean(g)
    cv2.imwrite(str(CACHE / 'cleaned_plate.png'), (255 - d * 255).astype(np.uint8))
    wd = compose(d)
    cv2.fillPoly(wd, [AXON_LOOP * F], 0.0)

    # Coarse centrelines: blur bridges the stipple of the dotted fibres into continuous ones.
    coarse = fill_pores(blur(wd, 2.2) > 0.2, PORE)
    # Thick parts: the soma's body, trunk and dendrites down to where they genuinely thin. Fat
    # stretches out in the crown (squeezed by the spline) stay pen strokes: stippled there,
    # they read as blots.
    thick = cv2.morphologyEx(coarse.astype(np.uint8), cv2.MORPH_OPEN, disk(8))
    _, lab, stats, _ = cv2.connectedComponentsWithStats(thick, connectivity=8)
    big = stats[:, cv2.CC_STAT_AREA] > 9000
    big[0] = False
    gy, gx = np.mgrid[0:H * F, 0:W * F]
    thick = (cv2.dilate(big[lab].astype(np.uint8), disk(2)) > 0) & (np.hypot(gx / F - SOMA[0], gy / F - SOMA[1]) < STIPPLE_R)
    skel = prune(thin(coarse), spur=17)  # longer cuts leave an isolated crown stretch in the night tree
    sk = Skeleton(skel)
    width = np.maximum(blur(wd, 2.5) * 2.5 * SQRT2PI,
                       2 * cv2.distanceTransform((blur(wd, 1.0) > 0.35).astype(np.uint8), cv2.DIST_L2, 3) - 1) * 1.2 / F
    peak = cv2.dilate(blur(wd, 1.0), np.ones((3, 3), np.uint8))

    idx = np.flatnonzero(sk.S)
    lookup = np.full(sk.S.size, -1, np.int64)
    lookup[idx] = np.arange(len(idx))
    py, px = sk.yx(idx)
    aff = np.stack([px, py], 1) / F
    # Bridge stipple gaps: each loose end joins the nearest other fragment within 5 plate px.
    comp = cv2.connectedComponents(skel.astype(np.uint8), connectivity=8)[1]
    bridges: dict[int, list[int]] = {}
    R = 5 * F
    for i in np.flatnonzero(sk.nb[idx] == 1):
        y, x = py[i], px[i]
        y0, x0 = max(y - R, 0), max(x - R, 0)
        win = comp[y0:y + R + 1, x0:x + R + 1]
        cand = np.argwhere((win > 0) & (win != comp[y, x]))
        if len(cand):
            cy, cx = cand[np.argmin(((cand - [y - y0, x - x0]) ** 2).sum(1))] + [y0, x0]
            if (cy - y) ** 2 + (cx - x) ** 2 <= R * R:
                j = int(lookup[sk.flat(cy, cx)])
                bridges.setdefault(int(i), []).append(j)
                bridges.setdefault(j, []).append(int(i))

    # Terminals: the connected free tip nearest each hint, pinned onto its essay dot by a
    # thin-plate spline that also pulls the crown's far rim back to the essay column. The soma,
    # a ring around it, the basal tree and the plate corners stay put.
    soma = int(np.argmin(((aff - SOMA) ** 2).sum(1)))
    lk, ix = lookup.tolist(), idx.tolist()
    reach, _ = dijkstra(sk, lk, ix, aff[:, 0].tolist(), aff[:, 1].tolist(), bridges, [soma])
    # A diagonal around an occupied corner is a redundant link, not a second arm at a tip.
    degree = np.zeros(len(idx), np.int8)
    for dy, dx in ((-1, 0), (0, -1), (0, 1), (1, 0)):
        degree += sk.S[idx + dy * sk.W2 + dx]
    for dy, dx in ((-1, -1), (-1, 1), (1, -1), (1, 1)):
        yoff = dy * sk.W2
        degree += sk.S[idx + yoff + dx] & ~(sk.S[idx + yoff] | sk.S[idx + dx])
    ends = np.flatnonzero((degree == 1) & np.isfinite(reach))
    bearing = lambda P: np.degrees(np.arctan2(P[..., 1] - SOMA[1], P[..., 0] - SOMA[0]))
    chosen = [int(ends[np.argmin(np.hypot(*(aff[ends] - hint).T))]) for hint in TIP_HINTS]
    off = np.abs(bearing(aff[chosen]) - bearing(np.array(DOTS, float)))
    assert (off <= 5).all(), f'terminal tips {np.round(off, 1)} deg off their dots\' bearings'
    v = aff - SOMA
    r, phi = np.hypot(*v.T), np.degrees(np.arctan2(v[:, 1], v[:, 0]))
    rim_src, rim_dst = [], []
    for b in np.arange(-80, 40, 4.0):
        sel = np.flatnonzero((np.abs(phi - b) < 2) & (r > 200))
        if len(sel) < 30:
            continue
        k = sel[np.argmax(r[sel])]
        # Rim tips stop at varied depths short of the column, not along a ruled line.
        L = (CLIP_X - 12 - SOMA[0]) / np.cos(np.radians(phi[k])) * (0.9 + 0.1 * abs(np.sin(b * 2.39)))
        # A rim pin near a terminal's bearing would fight the terminal pin over the same fibres.
        if r[k] > L and np.abs(bearing(aff[chosen]) - phi[k]).min() > 8:
            rim_src.append(aff[k])
            rim_dst.append(SOMA + v[k] * L / r[k])
    ring = [(SOMA[0] + r * np.cos(t), SOMA[1] + r * np.sin(t))
            for r, ts in ((110, np.arange(0, 360, 45)), (360, np.arange(100, 280, 30))) for t in np.radians(ts)]
    fixed = [SOMA, (0, 0), (W, 0), (W, H), (0, H), (590, 490), (300, 300)] + ring
    spline = tps(fixed + rim_src + [aff[t] for t in chosen], fixed + rim_dst + DOTS)
    final = spline(aff)

    # Distance along the fibres from the soma.
    src = int(np.argmin(((final - SOMA) ** 2).sum(1)))
    dist, pred = dijkstra(sk, lk, ix, final[:, 0].tolist(), final[:, 1].tolist(), bridges, [src])
    reached_pt = np.isfinite(dist)
    print(f"reached {reached_pt.mean():.3f} of fibre pixels, {len(bridges)} bridged ends")
    assert reached_pt[chosen].all(), f'terminal tips {np.flatnonzero(~reached_pt[chosen])} are not connected to the soma'
    pmask = np.zeros(len(idx), np.int64)
    paths = []
    for i, t in enumerate(chosen):
        path = [t]
        while pred[path[-1]] >= 0:
            path.append(int(pred[path[-1]]))
        pmask[path] |= 1 << i
        paths.append(np.array(path))
    attach = pmask.copy()
    for j in np.argsort(dist):
        if not reached_pt[j]:
            break
        if not attach[j] and pred[j] >= 0:
            attach[j] = attach[pred[j]]
    single = lambda m: int(m).bit_length() - 1 if m and not m & (m - 1) else -1
    pb = np.array([(single(m) if single(m) >= 0 else 8 + m) if m else
                   (single(a) if single(a) >= 0 else 5) for m, a in zip(pmask, attach)])
    pd = np.zeros(len(idx), np.int64)
    pd[reached_pt] = np.round(dist[reached_pt]).astype(np.int64)

    strokes, dots = [], []
    # Fibres outside the thick parts, tucked into the stipple along their own chains.
    for ch in merge(sk, sk.chains()):
        j = lookup[np.array(ch)]
        y, x = py[j], px[j]
        reached = reached_pt[j]
        vis = (~thick[y, x]) & reached
        if not vis.any():
            continue
        arc = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(final[j], axis=0).T))])
        for run in np.split(np.arange(len(j)), np.flatnonzero(np.diff(vis.astype(int))) + 1):
            if not vis[run[0]] or len(run) < 2:
                continue
            start, end = run[0], run[-1]
            # Short chains that only emerge from one stippled edge read as dangling stipple.
            if ((start == 0) != (end == len(j) - 1) and arc[-1] < TUCK
                    and not pmask[j[run]].any()):
                continue
            i0, i1 = start, end
            while i0 > 0 and reached[i0 - 1] and not vis[i0 - 1] and arc[start] - arc[i0 - 1] <= TUCK:
                i0 -= 1
            while i1 + 1 < len(j) and reached[i1 + 1] and not vis[i1 + 1] and arc[i1 + 1] - arc[end] <= TUCK:
                i1 += 1
            ext = slice(i0, i1 + 1)
            jj = j[ext]
            w, a = width[y[ext], x[ext]], peak[y[ext], x[ext]]
            for tucked, edge in ((slice(0, start - i0), start), (slice(end - i0 + 1, None), end)):
                u = np.clip(1.0 - np.abs(arc[ext][tucked] - arc[edge]) / TUCK, 0, 1)
                w[tucked] = np.minimum(w[tucked], width[y[edge], x[edge]]) * (0.3 + 0.7 * u)
                a[tucked] *= 0.15 + 0.85 * u
            emit(strokes, final[jj], w, a, pd[jj], pb[jj], pmask[jj])
    # Each terminal path's last stretch as one unbroken pen line ending in its essay dot, so
    # stipple gaps on the traced fibre never leave it reading as dashes.
    # The spline can fold a tip's last few px back on themselves; the line keeps only the
    # points that move steadily away from the dot, and within EASE of the dot it is a smooth
    # curve from where the fibre was heading into the dot, so it never overshoots.
    for i, path in enumerate(paths):
        tail = path[dist[path] >= dist[path[0]] - 90]
        r = np.hypot(*(final[tail] - DOTS[i]).T)
        tail = tail[r >= np.maximum.accumulate(r)][::-1]
        P = smooth(final[tail], 5)
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))])
        D = np.array(DOTS[i], float)
        far = np.flatnonzero(np.hypot(*(P - D).T) >= EASE)
        j = int(far[-1]) if len(far) else 0
        # A line that climbs past the dot's level before turning back to it is eased from there.
        over = np.flatnonzero((P[:-1, 1] - D[1]) * (P[0, 1] - D[1]) < 0)
        if len(over):
            j = min(j, max(int(over[0]) - 1, 1))
        if 0 < j < len(P) - 1:
            A = P[j]
            t = P[j] - P[j - 1]
            t /= np.hypot(*t) or 1
            L = np.hypot(*(D - A))
            # Cubic Bézier leaving A along the fibre (straight at the dot if the fibre heads away)
            # and arriving level, heading right into the dot as the titles read; its handles stay
            # between A's level and the dot's, so the line never rises past the dot and drops back.
            B1 = A + (t if t @ (D - A) > 0.3 * L else (D - A) / L) * L / 3
            B2 = D - np.array([L / 3, 0])
            for B in (B1, B2):
                B[1] = np.clip(B[1], min(A[1], D[1]), max(A[1], D[1]))
            u = ((s[j:] - s[j]) / (s[-1] - s[j]))[:, None]
            P[j:] = (1 - u) ** 3 * A + 3 * u * (1 - u) ** 2 * B1 + 3 * u ** 2 * (1 - u) * B2 + u ** 3 * D
        w = np.maximum(width[py[tail], px[tail]], 0.6 + 0.4 * smoothstep(s, 0, 20))
        w = np.minimum(w, 1.35)
        a = np.maximum(peak[py[tail], px[tail]], 0.75)
        k = rdp(np.column_stack([P, w * 0.8, a * 1.5]), 0.28)
        strokes.append((P[k], w[k], a[k], pd[tail][k], pb[tail][k]))

    # Thick parts (soma, trunk, roots): Cajal's own stipple, one dot per ink speck.
    _, near = cv2.distanceTransformWithLabels((~skel).astype(np.uint8), cv2.DIST_L2, 5,
                                              labelType=cv2.DIST_LABEL_PIXEL)
    sy, sx = np.nonzero(skel)
    by_label = np.zeros(near.max() + 1, np.int64)
    by_label[near[sy, sx]] = lookup[sk.flat(sy, sx)]
    tone = blur(wd, 0.8)
    jitter = np.random.default_rng(7).uniform(0, 0.02, tone.shape).astype(np.float32)
    specks = (tone + jitter == cv2.dilate(tone + jitter, disk(2))) & (tone > 0.3) & thick
    shade = blur(wd, 3.0)
    yy, xx = np.nonzero(specks)
    j = by_label[near[yy, xx]]
    keep = reached_pt[j]
    yy, xx, j = yy[keep], xx[keep], j[keep]
    P = spline(np.stack([xx, yy], 1) / F)
    clear = np.min([np.hypot(*(P - dot).T) for dot in DOTS], 0) >= CLEAR
    radius, ink = 0.34 + 1.2 * shade[yy, xx] ** 1.3, np.minimum(1, tone[yy, xx] * 1.1)
    for (x, y), r, a, dd, bb in zip(P[clear], radius[clear], ink[clear], pd[j][clear], pb[j][clear]):
        dots.append((x, y, r, a, dd, bb))

    terminals = [(*DOTS[i], int(pd[t])) for i, t in enumerate(chosen)]
    dots += [(x, y, *TERMINAL, dd, i) for i, (x, y, dd) in enumerate(terminals)]
    print(f'{len(strokes)} strokes, {sum(len(s[1]) for s in strokes)} points, {len(dots)} dots, '
          f'terminal d {[t[2] for t in terminals]}')
    return pack(strokes, dots, terminals)


def emit(strokes, P, w, a, d, b, own):
    """One traced chain -> smoothed, clipped, simplified strokes.
    Past the essay column only terminal paths survive (`own`, a bitmask of the paths a point is
    on); near each essay dot nothing does, as the terminal line drawn in build() arrives there."""
    P = smooth(P, 5)
    w_cap = 1.55 - 0.50 * smoothstep(d, 220, 650)
    w = np.clip(w, 0.55, w_cap)
    w = np.minimum(smooth(w[:, None], 9)[:, 0], w_cap)
    a = np.clip(smooth(a[:, None], 3)[:, 0], 0, 1)
    keep = ((P[:, 0] <= CLIP_X) | (own > 0)) & (P[:, 0] >= 0) & (P[:, 0] <= W) & (P[:, 1] >= 0) & (P[:, 1] <= H)
    for dot in DOTS:
        keep &= np.hypot(*(P - dot).T) >= CLEAR
    for run in np.split(np.arange(len(P)), np.flatnonzero(np.diff(keep.astype(int))) + 1):
        if not keep[run[0]] or len(run) < 2:
            continue
        p, ww = P[run], w[run].copy()
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
        if s[-1] < 1.2:
            continue
        # Cut ends taper off like a pen lifting, not a guillotine.
        if run[0] > 0:
            ww *= 0.25 + 0.75 * smoothstep(s, 0, 10)
        if run[-1] < len(P) - 1:
            ww *= 0.25 + 0.75 * smoothstep(s[-1] - s, 0, 10)
        k = rdp(np.column_stack([p, ww * 0.8, a[run] * 1.5]), 0.28)
        k = k if len(k) >= 2 else np.array([0, len(run) - 1])
        strokes.append((p[k], ww[k], a[run][k], d[run][k], b[run][k]))


def pack(strokes, dots, terminals) -> dict:
    """Packed form (see ink.ts). Every point belongs to the one cell, so `c` is always 0."""
    qx = lambda v: int(round(v / W * Q))
    qy = lambda v: int(round(v / H * Q))

    def delta(P):
        out, lx, ly = [], 0, 0
        for x, y in P:
            X, Y = qx(x), qy(y)
            out += [X - lx, Y - ly]
            lx, ly = X, Y
        return out

    def field(v):
        v = [int(x) for x in v]
        return v[0] if len(set(v)) == 1 else v

    packed = []
    for P, w, a, d, b in strokes:
        dd = [int(x) for x in d]
        packed.append([delta(P), [max(1, int(round(x * 5))) for x in w],
                       [int(np.clip(round(x * 50), 1, 50)) for x in a], 0,
                       [dd[0]] + [dd[i] - dd[i - 1] for i in range(1, len(dd))], field(b)])
    return {
        'W': W, 'H': H, 'q': Q, 'bg': BG, 'pal': PAL,
        'strokes': packed,
        'dots': [[qx(x), qy(y), int(round(r * 10)), int(round(a * 100)), 0, int(d), int(b)]
                 for x, y, r, a, d, b in dots],
        'terminals': [[qx(x), qy(y), d] for x, y, d in terminals],
    }


def render(t: dict, k: float, x0: float = 0, y0: float = 0, size=None, ss: int = 3,
           terminals: bool = True) -> np.ndarray:
    """Rasterises a packed trace as the site does (ink.ts: pieces/strokePieces under 'darken',
    then solid dots), optionally without the essay dots. RGB uint8."""
    w, h = size or (round(W * k), round(H * k))
    cov = np.zeros((h * ss, w * ss), np.uint8)
    K = k * ss * 16  # cv2 subpixel shift 4
    groups: dict[tuple[int, int], list[np.ndarray]] = {}
    for p, ww, aa, *_ in t['strokes']:
        P = (np.cumsum(np.array(p, float).reshape(-1, 2), 0) / Q * [W, H] - [x0, y0])
        wv, av = np.array(ww) / 5, np.array(aa) / 50
        n = len(wv)
        ink = av.copy()
        if n > 2:
            ink[1:-1] = (av[:-2] + 2 * av[1:-1] + av[2:]) / 4
        for i in range(n if n > 1 else 0):
            i0, i1 = max(i - 1, 0), min(i + 1, n - 1)
            lw = max((wv[i0] + 2 * wv[i] + wv[i1]) / 4 * k, 0.7)
            c = min(1, ink[i] * ((wv[i0] + 2 * wv[i] + wv[i1]) / 4 * k) / lw)
            A, B, C = (P[i0] + P[i]) / 2, P[i], (P[i] + P[i1]) / 2
            u = np.linspace(0, 1, 5)[:, None]
            seg = ((1 - u) ** 2 * A + 2 * u * (1 - u) * B + u ** 2 * C) * K
            groups.setdefault((int(c * 255), max(1, int(round(lw * ss)))), []).append(seg.astype(np.int32))
    for (c, th), segs in sorted(groups.items()):
        cv2.polylines(cov, segs, False, c, th, cv2.LINE_8, 4)
    ends = {(x, y) for x, y, _ in t['terminals']}
    for x, y, r, a, *_ in t['dots']:
        if terminals or (x, y) not in ends:
            cv2.circle(cov, (int((x / Q * W - x0) * K), int((y / Q * H - y0) * K)), int(r / 10 * K),
                       int(a / 100 * 255), -1, cv2.LINE_8, 4)
    f = cv2.resize(cov, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255 * (len(PAL) - 1)
    i = np.minimum(f.astype(int), len(PAL) - 2)
    pal = np.array(PAL, np.float32)
    return (pal[i] + (pal[i + 1] - pal[i]) * (f - i)[..., None]).astype(np.uint8)


if __name__ == '__main__':
    CACHE.mkdir(parents=True, exist_ok=True)
    t = build()
    assert [(round(x / Q * W), round(y / Q * H)) for x, y, _ in t['terminals']] == DOTS
    out = ROOT / 'src/lib/lab/trace.json'
    out.write_text(json.dumps(t, separators=(',', ':')))
    for step in ('connect-trace.mjs', 'prune-tree.mjs'):
        subprocess.run(['node', str(ROOT / 'scripts' / step)], check=True)
    t = json.loads(out.read_text())
    print(f'{out.relative_to(ROOT)}: {out.stat().st_size / 1024:.0f} KB')
    Image.fromarray(render(t, 1)).save(CACHE / 'plate.png')
    Image.fromarray(render(t, 3, 300, 560, (900, 450))).save(CACHE / 'plate-soma.png')
    Image.fromarray(render(t, 3, 0, 560, (1100, 1300))).save(CACHE / 'plate-basal.png')
    Image.fromarray(render(t, 2, 700, 140, (700, 700))).save(CACHE / 'plate-terminals.png')

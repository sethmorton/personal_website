#!/usr/bin/env python3
"""Cajal's own ink (1899, Wellcome L0040799), cleaned, as textures for the homepage cell.

    uv run --with numpy --with opencv-python-headless --with pillow python3 scripts/build-cajal-plate.py

Reads static/teaser/plates/cajal.jpg; writes
  static/ink/cajal-ink.webp        grey ink over the whole W x H plate, white paper
  static/ink/cajal-meta.png        R distance along the fibres, G branch mask, B sway weight
  src/lib/lab/cajalPlate.json      soma, distance scale, crown rim by bearing, the five essay tips
  static/ink/phone-figure.webp     the mobile day cyanotype on transparent paper
plus previews in .render-cache/overlap-qa/real-ink-v1/. The plate frame is trace.json's, so
the two can be swapped. `Fit` and `approach` are the reference for the page's own fit.
"""
import importlib.util
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from centrelines import Skeleton, blur, dijkstra, disk, fill_pores, prune, smoothstep, thin

spec = importlib.util.spec_from_file_location('trace', Path(__file__).with_name('build-cajal-trace.py'))
trace = importlib.util.module_from_spec(spec)
spec.loader.exec_module(trace)
ROOT, W, H, F, BG, PAL = trace.ROOT, trace.W, trace.H, trace.F, trace.BG, trace.PAL
SOMA = np.array(trace.SOMA, float)
OUT = ROOT / '.render-cache/overlap-qa/real-ink-v1'

INK_SIZE = (2379, 1488)
META = 4  # plate px per metadata texel
JOIN = 2.7  # plate px: ink farther than twice this from the cell is not part of it
# The fibre tips that run on into the essay dots, top to bottom (plate px).
TIPS = [(916, 256), (929, 307), (972, 381), (1022, 526), (1016, 654)]

# What is taken out by hand, plate px. Each polygon runs through bare paper or along a fibre's edge.
ERASE = [
    # Stray strand, its ring beside the trunk, and the twig that reached the bio's last line.
    [(389.5, 661.5), (391.5, 657), (396, 657.5), (394.5, 660.8), (391.5, 662.3)],  # a smudge on the soma's edge
    [(576, 478), (596, 478), (596, 562), (576, 562)],
    [(600, 458), (617, 458), (617, 502), (632, 524), (633, 536), (622, 541), (600, 515)],
    [(596, 408), (612, 408), (630, 450), (640, 486), (643, 494.5), (647.5, 496), (646, 506), (632, 506), (596, 430)],
    [(665, 356), (684, 356), (684, 385), (669, 384)],  # torn tuft above a twig
    # Hook, hair and the curling chain at the first tip; its own bead stays.
    [(884, 234), (912, 234), (909, 251), (905, 256), (899, 258.6), (893, 259.5), (886, 254)],
    [(900, 262), (905, 260.8), (909, 262), (914, 264), (914, 276), (898, 276), (895.5, 270), (899, 267)],
    [(886.5, 278), (897, 276), (897, 288), (886.5, 288)],
    [(918, 248), (946, 248), (946, 303.8), (934, 304.2), (934, 290), (918, 268)],
    [(928.5, 308.8), (946, 308.6), (946, 335), (934, 344.5), (926, 343.5), (924, 330), (926, 312)],
    [(930.5, 303), (956, 303), (956, 311), (930.5, 311)],
    [(948, 364), (958, 357), (960, 355.8), (970, 355.5), (970, 376), (946, 376)],  # loose beads
    [(980, 424), (994, 424), (994, 445), (980, 445)],
    [(700, 724), (740, 724), (740, 796), (700, 796)],  # thin ends that trail off in dashes
    [(781, 710.8), (790, 709), (803, 708.8), (811, 706.3), (824, 704), (842, 702), (964, 720), (964, 746), (880, 746), (836, 722), (790, 717), (780, 713)],
    # Around and below the fifth tip: its hook, loose rings, and chains that read as dashes.
    [(1017.5, 646), (1050, 636), (1070, 636), (1070, 668), (1020, 666), (1015.5, 658.5)],
    [(971, 582), (986, 582), (986, 592.5), (971, 592.5)],
    [(1005.5, 606), (1016, 606), (1034, 624), (1034, 636), (1018, 632), (1006.5, 619)],
    [(1014.5, 581.5), (1022, 580.5), (1040, 592), (1060, 605), (1060, 618), (1042, 614), (1012, 588)],
    [(999, 662.8), (1006, 661), (1012, 664), (1030, 668), (1062, 688), (1062, 704), (1040, 704), (999, 676)],
    [(966, 671), (980, 668.5), (1000, 680), (1030, 700), (1048, 712), (1048, 722), (1030, 722), (996, 706), (966, 677)],
    [(944, 677.5), (955, 673.8), (968, 671), (992, 690), (1016, 722), (1016, 738), (1000, 738), (972, 712), (944, 684)],
    [(961.5, 716), (988, 716), (988, 746), (961.5, 746)],
    # The axon's collaterals: lines left behind the trunk, then from its node back to AXON_LOOP.
    [(580.5, 597), (587, 594), (586, 610.5), (580.5, 611)],
    [(581.5, 622.8), (588, 624), (584, 631), (581, 629.5)],
    [(568.5, 649.8), (577, 648.8), (577, 656.5), (568.5, 656.5)],
    [(556, 672), (563.5, 664.8), (568, 666.2), (576, 667.5), (576, 675)],
    [(633, 684.5), (643, 684.5), (647, 698), (624, 698)],
    [(200, 776), (211, 772.5), (221, 769.5), (228, 784), (250, 791), (286, 794.5), (286, 800), (279, 806), (271, 810.5), (262, 812), (222, 800)],
    [(297, 796.5), (312, 798.5), (311, 813), (305, 816), (280, 813.5), (281, 809), (287, 803.5), (292, 802.3)],
    [(322, 806), (330, 801), (330, 823), (317, 823), (316.5, 813)],
    [(316.8, 799.3), (322, 799.8), (322, 802), (317, 801.6)],
    # The other collateral, up the left edge, between the dendrites it crosses.
    [(63, 545), (78, 545), (76, 569.5), (64, 568)],
    [(63, 577), (75, 575.5), (75, 601.5), (62.5, 601.5)],
    [(62.5, 607.5), (75.5, 606.5), (81, 629.5), (70, 632.5)],
    [(71, 638.5), (79, 637), (82, 638), (84, 645), (80, 643.5), (71, 641.5)],
    [(71, 646.5), (84, 648.5), (84, 668), (72, 668.5)],
    [(73, 680), (84, 679), (87, 683.5), (97, 694), (103, 714), (96, 712), (88, 706.5), (73, 686)],
    [(91, 719), (96, 719), (103.5, 725.5), (103.5, 732), (100, 734.5), (91, 733)],
    [(93.5, 739.5), (105, 738.5), (108, 771), (99, 775)],
    [(82, 665), (86, 666), (87.2, 673), (88.5, 679), (90.5, 688), (88, 686), (86.2, 679.5), (85.6, 674)],
    [(86.5, 704), (99, 709), (101, 714.5), (96, 714), (91, 711.5), (87.5, 709.5)],
    [(102, 725), (104.6, 725.5), (105, 731), (102, 731)],
    # The axon's sheath: broken lines either side of it that read as scratches.
    [(122, 772.5), (146, 770), (146, 772.8), (122, 775.9)],
    [(157, 768), (170, 763.2), (185, 760.5), (197, 761), (197, 763.2), (185, 763.6), (172, 766), (159, 769.6)],
    [(232, 752), (245, 746), (262, 742), (275, 737.5), (286, 733.5), (289, 736), (276, 741), (263, 746), (246, 751.5), (235, 756)],
    [(293, 731), (308, 725), (318, 721.5), (343, 713.5), (344, 717), (330, 722), (326, 725), (300, 733.5), (295, 733.5)],
    [(241, 761.6), (258, 759.3), (280, 753.5), (303, 745), (306, 747.5), (281, 758), (258, 763), (241, 765)],
    [(313, 743.8), (324, 737.7), (334, 731.2), (336, 734), (325, 742.5), (314, 747)],
    [(135, 782.6), (152, 780.9), (165, 780), (186, 773.6), (192, 772.8), (192, 775), (187, 777), (165, 783.5), (135, 785.6)],
    [(65, 777.5), (84, 776.5), (84, 779.6), (65, 780.6)],
    [(72, 791.6), (86, 787), (86, 790.5), (72, 794)],
]


def cell() -> np.ndarray:
    """The plate's darkness 0..1 on the W*F x H*F raster: the one cell, on bare paper."""
    scan = cv2.imread(str(ROOT / 'static/teaser/plates/cajal.jpg'), cv2.IMREAD_GRAYSCALE)
    d = trace.compose(trace.clean(scan.astype(np.float32)))
    # cv2 places vertices at 1/16 px.
    for poly in [trace.AXON_LOOP.tolist(), *ERASE]:
        cv2.fillPoly(d, [np.round(np.array(poly, float) * F * 16).astype(np.int32)], 0.0, cv2.LINE_8, 4)
    near = cv2.dilate((d > 0.35).astype(np.uint8), disk(round(JOIN * F)))
    lab = cv2.connectedComponents(near, connectivity=8)[1]
    d[lab != lab[int(SOMA[1]) * F, int(SOMA[0]) * F]] = 0
    return np.clip((d - 0.08) / 0.8, 0, 1)


def bearing(v: np.ndarray) -> np.ndarray:
    return np.degrees(np.arctan2(v[..., 1], v[..., 0]))


def fibres(d: np.ndarray):
    """Distance from the soma and branch mask for every meta texel, and the five tips."""
    skel = prune(thin(fill_pores(blur(d, 2.2) > 0.2, trace.PORE)), spur=17)
    sk = Skeleton(skel)
    idx = np.flatnonzero(sk.S)
    lookup = np.full(sk.S.size, -1, np.int64)
    lookup[idx] = np.arange(len(idx))
    py, px = sk.yx(idx)
    P = np.stack([px, py], 1) / F
    # Gaps in the stipple are bridged shortest first, each loose fragment to the growing cell.
    comp = cv2.connectedComponents(skel.astype(np.uint8), connectivity=8)[1][py, px]
    joined = comp == comp[np.argmin(((P - SOMA) ** 2).sum(1))]
    bridges: dict[int, list[int]] = {}
    widest = 0.0
    while not joined.all():
        to = nearest(py[joined], px[joined], np.flatnonzero(joined), skel.shape)[py, px]
        gap = np.where(joined, np.inf, np.hypot(*(P - P[to]).T))
        i = int(np.argmin(gap))
        bridges.setdefault(i, []).append(int(to[i]))
        bridges.setdefault(int(to[i]), []).append(i)
        joined |= comp == comp[i]
        widest = max(widest, gap[i])
    src = int(np.argmin(((P - SOMA) ** 2).sum(1)))
    dist, pred = dijkstra(sk, lookup.tolist(), idx.tolist(), P[:, 0].tolist(), P[:, 1].tolist(), bridges, [src])
    reached = np.isfinite(dist)
    print(f'{len(bridges)} bridged ends, the widest gap {widest:.1f}')
    assert reached.all()

    own = np.zeros(len(idx), np.int64)
    tips = []
    for i, hint in enumerate(TIPS):
        gap = np.where(reached, np.hypot(*(P - hint).T), np.inf)
        t = int(np.argmin(gap))
        assert gap[t] < 6, f'tip {i} is {gap[t]:.1f} px from its fibre'
        path = [t]
        while pred[path[-1]] >= 0:
            path.append(int(pred[path[-1]]))
        own[path] |= 1 << i
        back = P[path[int(np.searchsorted(dist[t] - dist[path], 12))]]
        v = P[t] - back
        v /= np.hypot(*v)
        tips.append([*P[t], *v, dist[t]])
    # A side twig belongs to the one essay whose branch it is on; shared and basal ones to none.
    attach = own.copy()
    for j in np.argsort(dist):
        if reached[j] and not attach[j] and pred[j] >= 0:
            attach[j] = attach[pred[j]]
    single = (attach > 0) & (attach & (attach - 1) == 0)
    mask = np.where(own > 0, own, np.where(single, attach, 32))

    # Texel centres take the nearest centreline's values; the trunk's whole breadth its path's.
    gy, gx = np.mgrid[0:H // META, 0:W // META]
    at = lambda sel: nearest(py[sel], px[sel], sel, (H * F, W * F))[(gy * META + META // 2) * F, (gx * META + META // 2) * F]
    j, k = at(np.flatnonzero(reached)), at(np.flatnonzero(own))
    C = np.stack([gx, gy], -1) * META + META / 2
    G = np.where(np.hypot(*(C - P[k]).transpose(2, 0, 1)) < np.interp(dist[k], [0, 150, 300], [24, 24, 3]), mask[k], mask[j])
    G[np.hypot(*(C - SOMA).transpose(2, 0, 1)) < 46] = 63
    # Bare paper needs neither, and is smaller without.
    near = cv2.dilate((d > 0.1).astype(np.uint8), disk(3 * META * F))[(META // 2) * F::META * F, (META // 2) * F::META * F] > 0
    return dist[j] * near, G * near, np.array(tips), C


def nearest(y, x, value, shape):
    """For each raster pixel, the `value` of the nearest (y, x)."""
    free = np.ones(shape, np.uint8)
    free[y, x] = 0
    _, lab = cv2.distanceTransformWithLabels(free, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    by = np.zeros(lab.max() + 1, np.int64)
    by[lab[y, x]] = value
    return by[lab]


def gauss(at, x, v, sigma):
    """Gaussian-weighted mean of the samples (x, v), at each of `at`."""
    w = np.exp(-((np.asarray(at)[:, None] - np.asarray(x)[None]) / sigma) ** 2 / 2)
    return (w @ np.asarray(v)) / w.sum(1)


def through(at, x, v, x0, v0, sigma=8):
    """gauss() over the samples (x, v) and the anchors (x0, v0), corrected to meet v at x."""
    x0, v, goal = [*x, *x0], np.array([*v, *v0], float), np.array(v, float)
    for _ in range(12):
        v[:len(goal)] += goal - gauss(x, x0, v, sigma)
    return gauss(at, x0, v, sigma)


def rim(d: np.ndarray):
    """How far the ink reaches from the soma at each bearing, smoothed."""
    y, x = np.nonzero(d > 0.3)
    v = np.stack([x, y], 1) / F - SOMA
    r, b = np.hypot(*v.T), bearing(v)
    deg = np.arange(-180, 180.1, 2.5)
    far = []
    for a in deg:
        near = r[np.abs((b - a + 180) % 360 - 180) < 4]
        far.append(max(near.max() if len(near) else 0, 200))
    turn = np.concatenate([deg[:-1] - 360, deg, deg[1:] + 360])
    return deg, gauss(deg, turn, np.concatenate([far[:-1], far, far[1:]]), 4)


# ---- The page's fit, as the previews draw it and as the site is to port it ----

class Fit:
    """Plate -> page: a similarity about the soma (scale k, turned by `turn`) whose crown, from radius
    INNER out to its rim, is swung onto the dots' bearings and drawn in to stop short of them."""
    INNER = 60

    def __init__(self, meta: dict, w: float, h: float, intro, dots):
        self.deg, self.rim = np.array(meta['rimDeg'], float), np.array(meta['rimR'], float)
        dots = np.array(dots, float)
        tips = np.array([[t['x'], t['y']] for t in meta['tips']]) - meta['soma']
        self.c = np.array(meta['soma'], float)
        self.soma = np.array([dots[0, 0] * 0.45, min(h * 0.85, max(h * 0.80, intro[3] + h * 0.165))])
        self.k = np.hypot(*(dots[0] - self.soma)) / 700
        # The whole cell leans as far as its trunk can while passing under the bio's corner.
        corner = np.array([intro[2] + 24, intro[3] + 24]) - self.soma
        self.turn = float(np.clip(bearing(corner) + 31, -9, 4))
        land = dots + [-44, 9] - self.soma
        b = bearing(tips)
        # Crown onto the dots; the basal tree's upper side down, away from the bio.
        self.swing = through(self.deg, b, bearing(land) - b - self.turn, [-240, -200, -165, -140, -105, -85, 30, 50, 70, 120, 160, 195, 220],
                             [-6, -12, -12, -12, 0, 0, 0, 0, 0, -6, -12, -12, -12])
        # No bearing's rim passes the column the tips land in, and the tips land on it.
        out = np.radians(np.clip(self.deg + self.turn + self.swing, -80, 80))
        column = land[0, 0] / self.k / np.cos(out)
        draw = np.where(np.abs(self.deg) < 80, np.minimum(1.06, column / self.rim), 1)
        self.draw = gauss(self.deg, self.deg, draw, 4)
        short = np.hypot(*land.T) / self.k / np.hypot(*tips.T) / np.interp(b, self.deg, self.draw)
        self.draw *= through(self.deg, b, short, [-85, -65, 20, 40], [1, 1, 1, 1])

    def __call__(self, P):
        v = np.asarray(P, float) - self.c
        r, b = np.hypot(v[..., 0], v[..., 1]), bearing(v)
        at = lambda t: np.interp(b, self.deg, t)
        e = smoothstep(r, self.INNER, at(self.rim))
        a = np.radians(b + self.turn + at(self.swing) * e)
        r = r * (1 + (at(self.draw) - 1) * e) * self.k
        return self.soma + np.stack([r * np.cos(a), r * np.sin(a)], -1)

    def inverse(self, Q):
        """Page -> plate, by stepping back the remaining error; the page uses a forward mesh."""
        P = self.c + (Q - self.soma) / self.k
        for _ in range(60):
            P = P - (self(P) - Q) / self.k * 0.7
        return P


def approach(fit: Fit, tip: dict, dot):
    """The pen line from a tip's landing place into its dot: centreline points and half widths, px."""
    A, D = fit([tip['x'], tip['y']]), np.array(dot, float)
    t = A - fit([tip['x'] - 8 * tip['tx'], tip['y'] - 8 * tip['ty']])
    t /= np.hypot(*t)
    L = np.hypot(*(D - A))
    u = np.linspace(0, 1, 64)[:, None]
    B = ((1 - u) ** 3 * A + 3 * u * (1 - u) ** 2 * (A + t * L * 0.38)
         + 3 * u ** 2 * (1 - u) * (D - [L * 0.45, 0]) + u ** 3 * D)
    u = u[:, 0]
    k = min(fit.k, 1.3)  # the dots do not grow with the page
    s = u * L / k
    bead = 1.7 * np.exp(-((s - 0.42 * s[-1]) / 3.4) ** 2)
    flare = 1.3 * smoothstep(s, s[-1] - 13, s[-1] - 4)
    rough = 1 + 0.14 * np.sin(2.1 * s + dot[1]) * np.sin(0.83 * s + 2)
    half = (0.8 + 0.15 * u + bead + flare) * rough * k
    return B, half


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    d = cell()
    ink = cv2.resize(d, INK_SIZE, interpolation=cv2.INTER_AREA)
    Image.fromarray((255 - ink * 255).round().astype(np.uint8)).save(
        ROOT / 'static/ink/cajal-ink.webp', quality=88, method=6)

    dist, mask, tips, C = fibres(d)
    deg, far = rim(d)
    d_max = float(np.ceil(dist.max() / 10) * 10)
    meta = {
        'W': W, 'H': H, 'soma': list(trace.SOMA), 'dMax': int(d_max),
        'rimDeg': [float(a) if a % 1 else int(a) for a in deg], 'rimR': [int(round(r)) for r in far],
        'tips': [{'x': round(x, 1), 'y': round(y, 1), 'tx': round(tx, 3), 'ty': round(ty, 3), 'd': int(round(s))}
                 for x, y, tx, ty, s in tips],
    }
    v = C - SOMA
    r = np.hypot(v[..., 0], v[..., 1])
    # By place, not by fibre, so crossing fibres drift together; still where the page holds them.
    sway = smoothstep(r / np.interp(bearing(v), deg, far), 0.2, 1)
    for x, y, *_ in tips:
        sway = sway * smoothstep(np.hypot(C[..., 0] - x, C[..., 1] - y), 4, 70)
    # 64 levels of sway are plenty for a few px of drift, and pack smaller.
    rgb = np.stack([dist / d_max * 255, mask, np.round(sway * 63) * 255 / 63], -1).round().astype(np.uint8)
    Image.fromarray(rgb).save(ROOT / 'static/ink/cajal-meta.png', optimize=True)
    (ROOT / 'src/lib/lab/cajalPlate.json').write_text(json.dumps(meta, separators=(',', ':')) + '\n')
    print('dMax', d_max, 'tips', *meta['tips'], sep='\n  ')
    phone(d)
    preview(d, rgb, meta)
    for f in ('static/ink/cajal-ink.webp', 'static/ink/cajal-meta.png', 'static/ink/phone-figure.webp', 'src/lib/lab/cajalPlate.json'):
        size = Image.open(ROOT / f).size if not f.endswith('json') else ''
        print(f'{f}: {(ROOT / f).stat().st_size} bytes {size}')


def phone(d: np.ndarray):
    """Concept D: a 2x cyanotype whose neuron and brushed edge reveal the page's paper."""
    w, h, s, ss = 390, 326, 2, 8
    a = np.radians(-14)
    c, sine = np.cos(a) * 0.66 * ss / F, np.sin(a) * 0.66 * ss / F
    m = np.array([[c, -sine, 0], [sine, c, 0]])
    m[:, 2] = np.array([112, 246]) * ss - m[:, :2] @ (SOMA * F)
    big = cv2.warpAffine(d, m, (w * ss, h * ss), flags=cv2.INTER_LINEAR)
    cov = smoothstep(cv2.resize(big, (w * s, h * s), interpolation=cv2.INTER_AREA), 0.1, 0.8) * 0.94

    rng = np.random.default_rng(11)
    yy = np.arange(h * s)[:, None] / s

    def noise(sx, sy):
        # Blur and normalize on the full lab viewport before cropping the masthead.
        a = rng.normal(size=(844 * s, w * s)).astype(np.float32)
        a = cv2.GaussianBlur(a, (0, 0), sigmaX=sx, sigmaY=sy)
        return a[:h * s] / a.std()

    edge = 312 + 3.2 * noise(70, 30) + 1.6 * noise(9, 9) + noise(26, 1.6)
    coat = 1 - smoothstep(yy - edge, -0.9, 0.9)
    pool = 0.05 * np.exp(-((yy - edge + 5) / 5) ** 2)
    tone = np.clip(0.94 + 0.013 * noise(150, 5) + 0.02 * noise(60, 50) + 0.012 * noise(0.9, 0.9) + pool, 0, 1)

    fig = np.empty((h * s, w * s, 4), np.uint8)
    fig[..., :3] = (0, 53, 102)
    fig[..., 3] = (coat * tone * (1 - cov) * 255).round()
    Image.fromarray(fig).save(ROOT / 'static/ink/phone-figure.webp', quality=84, method=6)


# Measured on the homepage: size, the bio's box (l, t, r, b) and the five dots, css px.
LAYOUTS = [
    (1280, 800, (64, 72, 473.6, 547.3), 760.8, (136.3, 226.8, 317.4, 425.9, 516.4)),
    (1440, 900, (72, 81, 532.8, 594.0), 858.4, (151.3, 260.3, 369.3, 478.4, 587.4)),
    (1920, 1080, (182.4, 97.2, 735.3, 697.6), 1130.1, (181.5, 312.3, 443.2, 574.0, 704.9)),
    (2560, 1440, (243.2, 129.6, 980.5, 917.7), 1513.4, (242.0, 416.5, 590.9, 765.4, 939.8)),
]


def preview(d, rgb, meta):
    """Checks the fit on each layout and draws it at 2x from the shipped texture."""
    Image.fromarray((255 - d * 255).astype(np.uint8)).save(OUT / 'plate-clean.png')
    Image.fromarray(np.stack([rgb[..., 0], rgb[..., 1] * 4, rgb[..., 2]], -1)).resize((W, H), 0).save(OUT / 'plate-meta.png')
    Image.open(ROOT / 'static/ink/phone-figure.webp').save(OUT / 'phone-figure.png')
    tex = 255 - np.asarray(Image.open(ROOT / 'static/ink/cajal-ink.webp').convert('L')).astype(np.float32)
    y, x = np.nonzero(cv2.resize(d, (W, H), interpolation=cv2.INTER_AREA) > 0.15)
    inked = np.stack([x, y], 1) + 0.5
    good = True
    for w, h, intro, dx, dys in LAYOUTS:
        dots = np.array([(dx, y) for y in dys])
        fit = Fit(meta, w, h, intro, dots)
        Q = fit(inked)
        clear = np.hypot(np.maximum(Q[:, 0] - intro[2], 0), np.maximum(Q[:, 1] - intro[3], 0)).min()
        J = np.stack([fit(inked + s) - Q for s in ([0.5, 0], [0, 0.5])], -1)
        fold = np.linalg.det(J).min() / (0.25 * fit.k ** 2)
        lines = [approach(fit, t, dot) for t, dot in zip(meta['tips'], dots)]
        run = [float(np.hypot(*(B[-1] - B[0]))) for B, _ in lines]
        print(f'{w}x{h}: soma {fit.soma.round(1)} k {fit.k:.3f} turn {fit.turn:.1f}, bio clearance {clear:.0f}px, crown ends '
              f'{dx - Q[:, 0].max():.0f}px before the dots, least area scale {fold:.2f}, approaches {np.round(run)}')
        draw_page(fit, tex, lines, dots, w, h)
        good &= clear >= 20 and fold > 0.1 and Q[:, 0].max() < dx - 10 and min(run) >= 25 and max(run) <= 65
    assert good, 'the fit breaks its bounds on a layout above'


def draw_page(fit, tex, lines, dots, w, h):
    step, s = 4, 2
    gy, gx = np.mgrid[0:h + 1:step, 0:w + 1:step].astype(float)
    P = fit.inverse(np.stack([gx, gy], -1)).astype(np.float32) * (INK_SIZE[0] / W) - 0.5
    # Grid vertices -> device pixel centres, as a mesh's varyings would be.
    yy, xx = np.mgrid[0:h * s, 0:w * s].astype(np.float32)
    at = lambda f: cv2.remap(f, (xx + 0.5) / s / step, (yy + 0.5) / s / step, cv2.INTER_LINEAR)
    cov = cv2.remap(tex, at(P[..., 0]), at(P[..., 1]), cv2.INTER_LINEAR, borderValue=0) / 255
    cov = smoothstep(cov, 0.1, 0.8)
    ss, pen = 4, np.zeros((h * s * 2, w * s * 2), np.uint8)
    for (B, half), dot in zip(lines, dots):
        for p, r in zip(B, half):
            cv2.circle(pen, tuple(np.round(p * ss * 16).astype(int).tolist()), round(r * ss * 16), 255, -1, cv2.LINE_AA, 4)
        cv2.circle(pen, tuple(np.round(dot * ss * 16).astype(int).tolist()), round(6.5 * ss * 16), 255, -1, cv2.LINE_AA, 4)
    cov = np.maximum(cov, cv2.resize(pen, (w * s, h * s), interpolation=cv2.INTER_AREA) / 255.0)
    up = h - (np.arange(h * s) + 0.5) / s
    cov = cov * np.interp(up, [30, 82, 118], [0, 0.55, 1])[:, None] * 0.94
    # A 2x screenshot of the homepage without its ink, if one has been put there; else bare paper.
    shot = OUT / f'bg/{w}x{h}.png'
    page = np.asarray(Image.open(shot).convert('RGB')).astype(np.float32) if shot.exists() else np.full((h * s, w * s, 3), BG, np.float32)
    out = np.minimum(page, page + (np.array(PAL[-1], np.float32) - page) * cov[..., None]).round().astype(np.uint8)
    Image.fromarray(out).save(OUT / f'day_{w}x{h}.png')
    m = 78 * fit.k
    crops = [out[max(0, int((y - m) * s)):int((y + m) * s), int((x - 1.7 * m) * s):int((x + 0.3 * m) * s)] for x, y in dots]
    size = (560, 560)
    Image.fromarray(np.hstack([cv2.resize(c, size, interpolation=cv2.INTER_CUBIC) for c in crops])).save(OUT / f'dots_{w}x{h}.png')


if __name__ == '__main__':
    main()

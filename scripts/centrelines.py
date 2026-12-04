"""Centreline tracing helpers for scripts/build-cajal-trace.py: pore filling, Zhang-Suen
thinning, the skeleton as a pixel graph (chains, spur pruning, smooth merging, shortest paths)
and polyline tools (moving average, Ramer-Douglas-Peucker, thin-plate spline)."""
import heapq

import cv2
import numpy as np


def fill_pores(mask: np.ndarray, area: int) -> np.ndarray:
    """Fills enclosed gaps up to `area` px (pores in a stippled fibre) so it thins to one
    centreline instead of a ladder; larger enclosures, like the double-walled axon, stay open."""
    n, lab, stats, _ = cv2.connectedComponentsWithStats((~mask).astype(np.uint8), connectivity=4)
    pore = stats[:, cv2.CC_STAT_AREA] <= area
    pore[np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))] = False
    return mask | pore[lab]


# Zhang-Suen thinning via lookup tables. Neighbour bits: N=1, NE=2, E=4, SE=8, S=16, SW=32, W=64, NW=128.
_KERNEL = np.array([[128, 1, 2], [64, 0, 4], [32, 16, 8]], np.float32)


def _zs_luts():
    a, b = np.zeros(256, bool), np.zeros(256, bool)
    for code in range(256):
        p = [(code >> k) & 1 for k in range(8)]
        n = sum(p)
        t = sum(p[k] == 0 and p[(k + 1) % 8] == 1 for k in range(8))
        if 2 <= n <= 6 and t == 1:
            a[code] = p[0] * p[2] * p[4] == 0 and p[2] * p[4] * p[6] == 0
            b[code] = p[0] * p[2] * p[6] == 0 and p[0] * p[4] * p[6] == 0
    return a, b


def thin(mask: np.ndarray) -> np.ndarray:
    img = mask.astype(np.float32)
    luts = _zs_luts()
    while True:
        changed = False
        for lut in luts:
            code = cv2.filter2D(img, -1, _KERNEL, borderType=cv2.BORDER_CONSTANT).astype(np.int32)
            rm = (img > 0) & lut[code]
            if rm.any():
                img[rm] = 0
                changed = True
        if not changed:
            return img > 0


def blur(a: np.ndarray, s: float) -> np.ndarray:
    return cv2.GaussianBlur(a, (0, 0), s)


def disk(r: int) -> np.ndarray:
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))


class Skeleton:
    """A thinned raster as pixel chains between junctions/ends, on a 1px-padded flat index."""

    def __init__(self, skel: np.ndarray):
        self.h, self.w = skel.shape
        self.W2 = self.w + 2
        self.S = np.pad(skel, 1).ravel()
        nb = cv2.filter2D(np.pad(skel, 1).astype(np.float32), -1, np.ones((3, 3), np.float32),
                          borderType=cv2.BORDER_CONSTANT).ravel().astype(np.int32) - self.S
        self.nb = nb
        self.offs = [dy * self.W2 + dx for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dy or dx]
        self.node = self.S & (nb != 2)

    def yx(self, p):
        p = np.asarray(p)
        return p // self.W2 - 1, p % self.W2 - 1

    def flat(self, y, x):
        return (np.asarray(y) + 1) * self.W2 + np.asarray(x) + 1

    def chains(self) -> list[list[int]]:
        S, node, offs = self.S, self.node, self.offs
        seen = np.zeros(S.size, bool)
        out = []

        def walk(prev, cur, chain):
            while True:
                nxt = [r for r in (cur + o for o in offs) if S[r] and r != prev]
                if node[cur] or not nxt:
                    return chain
                r = nxt[0]
                if seen[r] and not node[r]:
                    return chain + [r]
                seen[r] = True
                chain.append(r)
                prev, cur = cur, r

        for p in np.flatnonzero(node):
            for o in offs:
                q = p + o
                if S[q] and not node[q] and not seen[q]:
                    seen[q] = True
                    out.append(walk(p, q, [p, q]))
        for p in np.flatnonzero(S & ~node & ~seen):  # closed loops with no junction
            if not seen[p]:
                nxt = [r for r in (p + o for o in offs) if S[r]]
                seen[p] = seen[nxt[0]] = True
                out.append(walk(p, nxt[0], [p, nxt[0]]))
        return out


def prune(skel: np.ndarray, spur: int, rounds: int = 2) -> np.ndarray:
    """Drops short end branches (thinning hair on bumps) and lone specks."""
    skel = skel.copy()
    for _ in range(rounds):
        sk = Skeleton(skel)
        for ch in sk.chains():
            ends = [sk.nb[ch[0]], sk.nb[ch[-1]]]
            if len(ch) < spur and min(ends) <= 1 and max(ends) >= 3:
                y, x = sk.yx(ch[1:] if ends[0] >= 3 else ch[:-1])
                skel[y, x] = False
    n, lab, stats, _ = cv2.connectedComponentsWithStats(skel.astype(np.uint8), connectivity=8)
    small = stats[:, cv2.CC_STAT_AREA] < spur
    small[0] = False
    skel[small[lab]] = False
    return skel


def merge(sk: Skeleton, chains: list[list[int]]) -> list[list[int]]:
    """Joins chains through junctions where they run on most smoothly, for longer strokes."""
    def direction(ch, end):
        a = ch[0] if end == 0 else ch[-1]
        b = ch[min(6, len(ch) - 1)] if end == 0 else ch[max(-7, -len(ch))]
        (ya, xa), (yb, xb) = sk.yx(a), sk.yx(b)
        v = np.array([xb - xa, yb - ya], float)
        return v / (np.hypot(*v) or 1)

    at: dict[int, list[tuple[int, int]]] = {}
    for i, ch in enumerate(chains):
        if ch[0] != ch[-1]:
            at.setdefault(ch[0], []).append((i, 0))
            at.setdefault(ch[-1], []).append((i, 1))
    # Junction pixels within a cluster are distinct flat indices; group them by 8-connectivity.
    link: dict[tuple[int, int], tuple[int, int]] = {}
    lab = cv2.connectedComponents(sk.node.reshape(sk.h + 2, sk.w + 2).astype(np.uint8), connectivity=8)[1].ravel()
    clusters: dict[int, list[tuple[int, int]]] = {}
    for p, ends in at.items():
        clusters.setdefault(lab[p], []).extend(ends)
    for ends in clusters.values():
        dirs = {e: direction(chains[e[0]], e[1]) for e in ends}
        pairs = sorted(((float(dirs[a] @ dirs[b]), a, b) for i, a in enumerate(ends) for b in ends[i + 1:]
                        if a[0] != b[0]))
        for cos, a, b in pairs:
            if cos > -0.6:
                break
            if a not in link and b not in link:
                link[a], link[b] = b, a
    out, used = [], set()
    for i in range(len(chains)):
        if i in used:
            continue
        # Walk back to the start of this run, then forward collecting chains.
        j, end = i, 0
        while (j, end) in link:
            k, e = link[(j, end)]
            if k == i:
                break
            j, end = k, 1 - e
        seq, cur, start_end = [], j, end
        while cur not in used:
            used.add(cur)
            ch = chains[cur] if start_end == 0 else chains[cur][::-1]
            seq.extend(ch[1:] if seq and ch[0] == seq[-1] else ch)
            nxt = link.get((cur, 1 - start_end))
            if not nxt:
                break
            cur, start_end = nxt
        out.append(seq)
    return out


def smoothstep(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def tps(src, dst):
    """Thin-plate spline through the anchors (as tps() in src/lib/lab/ink.ts)."""
    S, D = np.asarray(src, float), np.asarray(dst, float)
    n = len(S)
    U = lambda r2: r2 * np.log(np.maximum(r2, 1e-12))
    aff = lambda X: np.hstack([np.ones((len(X), 1)), X])
    M = np.block([[U(((S[:, None] - S[None]) ** 2).sum(-1)), aff(S)], [aff(S).T, np.zeros((3, 3))]])
    wts = np.linalg.solve(M, np.vstack([D, np.zeros((3, 2))]))
    return lambda X: aff(X) @ wts[n:] + U(((X[:, None] - S[None]) ** 2).sum(-1)) @ wts[:n]


def rdp(P: np.ndarray, eps: float) -> np.ndarray:
    """Ramer-Douglas-Peucker on rows of P (any dims); returns kept indices."""
    keep = np.zeros(len(P), bool)
    keep[[0, -1]] = True
    stack = [(0, len(P) - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1:
            continue
        seg = P[j] - P[i]
        L = seg @ seg
        t = np.clip(((P[i + 1:j] - P[i]) @ seg) / L, 0, 1) if L else np.zeros(j - i - 1)
        dist = np.linalg.norm(P[i + 1:j] - (P[i] + t[:, None] * seg), axis=1)
        k = int(np.argmax(dist))
        if dist[k] > eps:
            keep[i + 1 + k] = True
            stack += [(i, i + 1 + k), (i + 1 + k, j)]
    return np.flatnonzero(keep)


def smooth(P: np.ndarray, n: int) -> np.ndarray:
    """Moving average along a polyline with its ends held."""
    if len(P) < 3 or n < 2:
        return P
    k = np.ones(n) / n
    pad = np.concatenate([np.repeat(P[:1], n, 0), P, np.repeat(P[-1:], n, 0)])
    out = np.stack([np.convolve(pad[:, i], k, 'same')[n:-n] for i in range(P.shape[1])], 1)
    out[0], out[-1] = P[0], P[-1]
    return out


def dijkstra(sk: Skeleton, lookup, idx, X, Y, bridges, srcs: list[int]):
    n = len(idx)
    dist = [float('inf')] * n
    pred = [-1] * n
    for s in srcs:
        dist[s] = 0.0
    heap = [(0.0, s) for s in srcs]
    offs = sk.offs
    while heap:
        dd, i = heapq.heappop(heap)
        if dd > dist[i]:
            continue
        p, xi, yi = idx[i], X[i], Y[i]
        nbrs = [lookup[p + o] for o in offs]
        for j in [j for j in nbrs if j >= 0] + bridges.get(i, []):
            nd = dd + ((X[j] - xi) ** 2 + (Y[j] - yi) ** 2) ** 0.5
            if nd < dist[j]:
                dist[j], pred[j] = nd, i
                heapq.heappush(heap, (nd, j))
    return np.array(dist), np.array(pred)

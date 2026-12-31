#!/usr/bin/env python3
"""Draw the two share-price charts and the pension sketch in "Why I Love New Zealand".

    uv run --with fonttools --with brotli python scripts/build-nz-charts.py

Writes a desktop and a phone (342px) SVG of each, so labels stay readable on both, with a subset
of Source Sans 3 embedded because <img> cannot see page fonts. Titles use the system's Georgia.

Sources, retrieved 30 December 2026:
  NZ_SHARES  OECD, share prices for New Zealand, 2015 = 100, monthly (FRED SPASTT01NZM661N).
             Matches the NZSE Gross Index plotted in the NZ Official Yearbook 1988-89, p. 687.
  SP500      S&P 500 month-end closes (Yahoo Finance ^GSPC).
  BILL_RATE  OECD, 90-day rates for New Zealand, monthly average, % (FRED IR3TBB01NZM156N).
"""
import base64
import io
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "static/blog/why_i_love_new_zealand"
FONT = ROOT / "static/fonts/source-sans-3-normal-400-500.woff2"

# Light tokens from src/lib/styles/theme.css; --art turns them for the night.
INK, MUTED, BLUE = "#252936", "#656975", "#28617a"

NZ_SHARES = {
    1984: [45.33, 45.15, 42.09, 42.56, 45.39, 43.39, 42.67, 39.51, 40.81, 40.95, 43.15, 46.32],
    1985: [45.38, 45.89, 46.18, 45.05, 50.22, 50.6, 54.38, 55.37, 52.62, 51.18, 53.41, 58.52],
    1986: [60.67, 63.55, 68.7, 74.97, 76.8, 80.89, 89.64, 97.72, 101.72, 116.74, 124.36, 121.54],
    1987: [105.28, 96.14, 102.58, 96.75, 91.25, 92.89, 97.76, 113.83, 114.78, 81.79, 67.8, 60.36],
    1988: [57.11, 50.1, 59.93, 59.07, 58.42, 57.88, 59.31, 59.22, 56.68, 57.95, 54.15, 53.39],
    1989: [57.38, 55.33, 54.6, 55.96, 54.09, 55.28, 56.33, 70.33, 67.13, 62.5, 61.43, 59.05],
    1990: [58.71, 55.14, 52.58, 51.53, 51.85, 53.03, 54.95, 49.94, 46.42, 42.46, 38.4, 35.96],
    1991: [34.97, 38.82, 37.72, 39.65, 43.0, 40.96, 41.2, 40.13, 39.75, 41.71, 43.55, 41.78],
    1992: [43.19, 43.01, 42.15, 41.18, 44.34, 45.04, 45.77, 44.41, 43.48, 41.0, 42.77, 45.46],
}
SP500 = {
    1986: [211.78, 226.92, 238.9, 235.52, 247.35, 250.84, 236.12, 252.93, 231.32, 243.98, 249.22, 242.17],
    1987: [274.08, 284.2, 291.7, 288.36, 290.1, 304.0, 318.66, 329.8, 321.83, 251.79, 230.3, 247.08],
    1988: [257.07, 267.82, 258.89, 261.33, 262.16, 273.5, 272.02, 261.52, 271.91, 278.97, 273.7, 277.72],
    1989: [297.47, 288.86, 294.87, 309.64, 320.52, 317.98, 346.08, 351.45, 349.15, 340.36, 345.99, 353.4],
    1990: [329.08, 331.89, 339.94, 330.8, 361.23, 358.02, 356.15, 322.56, 306.05, 304.0, 322.22, 330.22],
    1991: [343.93, 367.07, 375.22, 375.34, 389.83, 371.16, 387.81, 395.43, 387.86, 392.45, 375.22, 417.09],
    1992: [408.78, 412.7, 403.69, 414.95, 415.35, 408.14, 424.21, 414.03, 417.8, 418.68, 431.35, 435.71],
}
BILL_RATE = {
    1984: [13.5, 13.88, 13.25, 14.1, 14.25, 16.0, 15.38, 15.25, 16.02, 17.6, 15.79, 15.25],
    1985: [17.31, 20.27, 26.47, 22.07, 24.25, 23.73, 24.02, 26.13, 27.2, 26.57, 22.03, 19.61],
    1986: [22.26, 23.52, 22.39, 21.54, 17.77, 15.31, 16.45, 16.49, 16.03, 16.28, 18.19, 22.67],
    1987: [23.51, 25.23, 26.06, 26.35, 22.51, 19.22, 18.46, 18.1, 19.09, 19.77, 18.21, 16.81],
    1988: [16.97, 16.76, 15.99, 15.9, 16.21, 15.86, 14.99, 14.5, 14.42, 14.26, 14.34, 14.51],
    1989: [13.8, 13.4, 13.32, 13.34, 13.49, 13.52, 13.4, 12.98, 13.42, 13.85, 13.88, 14.07],
}


def series(data, first, last, base=1.0, at=1.0):
    """[(decimal year, value)]; `at` places a point within its month (1 = month end)."""
    return [
        (y + (m + at) / 12, v / base)
        for y in range(first, last + 1)
        for m, v in enumerate(data[y])
    ]


class Plate:
    """A framed figure: rule, serif title, unit, then room for panels, then the source."""

    def __init__(self, width, height, title, unit, source=""):
        self.width, self.height, self.out = width, height, []
        self.phone = width < 400
        self.size = 14 if self.phone else 16
        self.rule(0.75, INK, 1.5)
        lines = title if self.phone else (" ".join(title),)
        y = 14
        for line in lines:
            y += 24 if self.phone else 34
            self.text(0, y, line, size=20 if self.phone else 27, serif=True)
        y += 24 if self.phone else 28
        self.text(0, y, unit, MUTED)
        self.top = y  # panels start below this
        self.foot = height - (30 if source else 1)
        self.hairline(self.foot)
        if source:
            self.text(0, height - 9, source, MUTED, size=12 if self.phone else 13)

    def rule(self, y, colour, width=1, left=0, right=None, opacity=1):
        self.out.append(f'<path d="M{left} {y}H{right or self.width}" stroke="{colour}" stroke-width="{width}" stroke-opacity="{opacity}"/>')

    def hairline(self, y, left=0, right=None):
        """Faint by opacity: a pale grey would turn as dark as the page at night."""
        self.rule(y, MUTED, 1, left, right, 0.25)

    def text(self, x, y, value, fill=INK, anchor="start", bold=False, size=None, serif=False):
        style = f' font-size="{size}"' if size else ""
        style += ' font-family="Georgia, serif"' if serif else ""
        style += ' font-weight="500"' if bold else ""
        self.out.append(
            f'<text x="{x:.1f}" y="{y:.1f}" fill="{fill}" text-anchor="{anchor}"{style}>{value}</text>'
        )

    def figure(self, x, y, number, words, colour, anchor="start"):
        """A number worth remembering, with what it is beside it."""
        self.text(
            x, y,
            f'<tspan font-family="Georgia, serif" font-weight="400" font-size="{21 if self.phone else 28}">'
            f"{number}</tspan> {words}",
            colour, anchor, True,
        )

    def fade(self, name, d, colour, top, bottom, strength):
        """Ink under a line, gone by the time it reaches the axis."""
        self.out.append(
            f'<linearGradient id="{name}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="{top}" y2="{bottom}">'
            f'<stop stop-color="{colour}" stop-opacity="{strength}"/>'
            f'<stop offset="1" stop-color="{colour}" stop-opacity="0"/></linearGradient>'
            f'<path d="{d}" fill="url(#{name})"/>'
        )

    def curve(self, d, colour, width):
        self.out.append(
            f'<path d="{d}" fill="none" stroke="{colour}" stroke-width="{width}" '
            f'stroke-linejoin="round" stroke-linecap="round"/>'
        )

    def dot(self, x, y, colour):
        for r, opacity in ((14, 0.1), (8.5, 0.2), (4, 1)):
            self.out.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{colour}" fill-opacity="{opacity}"/>')

    def mark(self, x, top, bottom):
        self.out.append(f'<path d="M{x} {top}V{bottom}" stroke="{MUTED}" stroke-dasharray="1 4" stroke-linecap="round"/>')


class Panel:
    """Axes on a plate."""

    def __init__(self, plate, top, bottom, years, ymax, right=5):
        self.plate, self.top, self.bottom = plate, top, bottom
        self.years, self.ymax = years, ymax
        self.left = 32 if plate.phone else 40
        self.right = plate.width - right

    def x(self, t):
        first, last = self.years
        return round(self.left + (t - first) / (last - first) * (self.right - self.left), 1)

    def y(self, v):
        return round(self.bottom - v / self.ymax * (self.bottom - self.top), 1)

    def at(self, point):
        return self.x(point[0]), self.y(point[1])

    def grid(self, ticks, right=None):
        for v in ticks:
            self.plate.hairline(self.y(v), self.left, right or self.right)
            self.plate.text(self.left - 9, self.y(v) + 5, v, MUTED, "end")
        self.plate.rule(self.bottom, MUTED, 1, self.left, self.right)

    def year_labels(self):
        for year in range(*self.years):
            self.plate.text(self.x(year + 0.5), self.bottom + 22, year, MUTED, "middle")

    def line(self, data, colour, width, strength):
        d = "M" + "L".join(f"{self.x(t)} {self.y(v)}" for t, v in data)
        area = f"{d}V{self.bottom}H{self.x(data[0][0])}Z"
        top = min(self.y(v) for _, v in data)
        self.plate.fade(f"fade{len(self.plate.out)}", area, colour, top, self.bottom, strength)
        self.plate.curve(d, colour, width)


CRASH = 1987 + (9 + 19 / 31) / 12  # 19 October in New York, 20 October in Wellington
ELECTION = 1984 + (6 + 14 / 31) / 12


def recovery(width, height):
    us = series(SP500, 1986, 1992, SP500[1987][8] / 100)
    nz = series(NZ_SHARES, 1986, 1992, NZ_SHARES[1987][8] / 100)
    f = Plate(
        width, height,
        ("Share prices in the US", "and New Zealand"),
        "September 1987 = 100",
        "Sources: OECD, S&amp;P 500",
    )
    p = Panel(f, f.top + (44 if f.phone else 30), f.foot - 38, (1986, 1993), 150, 16 if f.phone else 124)
    p.grid((50, 100))
    p.grid((150,), 204 if f.phone else None)  # stops short of the label over the last point
    p.year_labels()
    p.line(us, MUTED, 1.75, 0.16)
    p.line(nz, BLUE, 3, 0.34)
    f.mark(p.x(CRASH), p.top + 4, p.bottom)
    line = f.size + 4
    f.text(p.x(CRASH) + 9, p.top + line, "Black Monday", bold=True)
    f.text(p.x(CRASH) + 9, p.top + 2 * line, "19 October 1987", MUTED)
    f.dot(*p.at(us[12 + 8]), INK)
    for data, name, colour in ((us, "United States", MUTED), (nz, "New Zealand", BLUE)):
        x, y = p.at(data[-1])
        value = f"{data[-1][1]:.0f}"
        f.dot(x, y, colour)
        if f.phone:
            below = data is nz  # under its line, clear of the gridline at 50
            f.figure(width, y + (38 if below else -20), value, name, colour, "end")
        else:
            f.text(x + 22, y - 4, name, colour, bold=True)
            f.text(x + 22, y + 26, value, colour, size=30, serif=True)
    return f.out


def boom(width, height):
    years = (1984, 1990)
    nz = series(NZ_SHARES, 1984, 1989, NZ_SHARES[1984][6] / 100)
    rate = series(BILL_RATE, 1984, 1989, at=0.5)
    f = Plate(
        width, height,
        ("New Zealand share prices", "and interest rates"),
        "Share prices, July 1984 = 100",
        "Sources: OECD, New Zealand Geographic",
    )
    line = f.size + 4
    lower = 96 if f.phone else 120
    q = Panel(f, f.foot - 38 - lower, f.foot - 38, years, 34)
    p = Panel(f, f.top + 16, q.top - 58, years, 370)
    p.grid((100, 200, 300))
    f.text(0, q.top - (24 if f.phone else 16), "90-day interest rate, %", MUTED)
    q.grid((10, 20, 30))
    q.year_labels()
    p.line(nz, BLUE, 3, 0.36)
    q.line(rate, INK, 1.75, 0.16)
    f.mark(p.x(ELECTION), p.y(240), p.bottom)
    f.mark(p.x(CRASH), p.top + 4, p.bottom)
    for t in (ELECTION, CRASH):
        f.mark(q.x(t), q.top + 14, q.bottom)
    f.text(p.x(ELECTION) + 9, p.y(64), "Labour elected", bold=True)
    f.text(p.x(ELECTION) + 9, p.y(64) + line, "July 1984", MUTED)
    peak, low, april = nz[3 * 12 + 8], nz[4 * 12 + 1], rate[3 * 12 + 3]
    f.dot(*p.at(peak), BLUE)
    f.dot(*p.at(low), BLUE)
    f.dot(*q.at(april), INK)
    x = p.x(CRASH)
    f.text(x - 9, p.top + line, "309 listed companies", BLUE, "end", True)
    f.text(x - 9, p.top + 2 * line, "Over 40% of adults own shares", BLUE, "end", True)
    f.text(x + 9, p.top + line, "Black Tuesday", bold=True)
    f.text(x + 9, p.top + 2 * line, "20 October 1987", MUTED)
    fall = round((1 - low[1] / peak[1]) * 100)
    x, y = p.at(low)
    f.text(x - 4, y + (36 if f.phone else 46), f"−{fall}%", BLUE, size=24 if f.phone else 34, serif=True)
    f.text(x - 2, y + (54 if f.phone else 68), "by February 1988" if not f.phone else "by Feb 1988", MUTED)
    x, y = q.at(april)
    f.figure(x, y - 21, f"{april[1]:.0f}%", "April 1987", INK, "middle")
    return f.out


def brake(width, height):
    """How Sweden's automatic balancing works, drawn by hand: no data."""
    f = Plate(width, height, ("Sweden’s automatic brake",), "A sketch of the idea, not data")
    top, bottom = f.top + 8, height - 34

    def path(*stops):
        """A smooth line through (across, up, slope) stops, all as shares of the frame."""
        px = lambda u: round(u * width, 1)
        py = lambda v: round(bottom - v / 0.9 * (bottom - top), 1)
        d = f"M{px(stops[0][0])} {py(stops[0][1])}"
        for (u, v, m), (u1, v1, m1) in zip(stops, stops[1:]):
            third = (u1 - u) / 3
            d += f"C{px(u + third)} {py(v + m * third)} {px(u1 - third)} {py(v1 - m1 * third)} {px(u1)} {py(v1)}"
        return d

    # One line until contributions slow, two until the books balance, then one again.
    fast, slow = 1.1, 0.2
    start, slows = (0, 0.2, fast), (0.24, 0.464, fast)
    brakes, balanced, end = (0.48, 0.728, fast), (0.80, 0.666, slow), (1, 0.706, slow)
    paid_in = path(start, slows, (0.44, 0.594, slow), balanced, end)
    paid_out = path(start, brakes, balanced, end)
    promised = path(brakes, (0.60, 0.86, fast))
    x = lambda stop: round(stop[0] * width, 1)
    y = lambda v: round(bottom - v / 0.9 * (bottom - top), 1)
    f.fade("paid", f"{paid_out}V{bottom}H0Z", BLUE, y(0.76), bottom, 0.3)
    f.rule(bottom, MUTED)
    f.out.append(
        f'<path d="{promised}" fill="none" stroke="{MUTED}" stroke-dasharray="1 5" stroke-linecap="round"/>'
    )
    f.curve(paid_in, MUTED, 1.75)
    f.curve(paid_out, BLUE, 3)
    for stop, name in ((brakes, "Brake on"), (balanced, "Balanced")):
        f.mark(x(stop), y(stop[1]), bottom)
        f.dot(x(stop), y(stop[1]), BLUE)
        f.text(x(stop), bottom + 22, name, anchor="middle", bold=True)
    f.text(x(brakes) - 18, y(0.80), "Pensions paid out", BLUE, "end", True)
    f.text(x(brakes) - 12, y(0.30), "Money paid in", MUTED, "end", True)
    return f.out


def font(text):
    f = TTFont(FONT, recalcTimestamp=False)  # same input, same file
    s = subset.Subsetter(subset.Options(layout_features=["kern", "tnum"]))
    s.populate(text=text)
    s.subset(f)
    f.flavor = "woff2"
    buffer = io.BytesIO()
    f.save(buffer)
    return base64.b64encode(buffer.getvalue()).decode()


def write(name, draw, width, height):
    body = "\n".join(draw(width, height))
    face = font("".join(chr(c) for c in range(32, 127)))
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{name}.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'viewBox="0 0 {width} {height}" font-family="\'Source Sans 3\', sans-serif" '
        f'font-size="{14 if width < 400 else 16}" font-variant-numeric="tabular-nums">\n'
        f"<style>@font-face{{font-family:'Source Sans 3';font-weight:400 500;"
        f"src:url(data:font/woff2;base64,{face}) format('woff2')}}</style>\n{body}\n</svg>\n"
    )


write("recovery", recovery, 840, 520)
write("recovery-phone", recovery, 342, 430)
write("boom", boom, 840, 700)
write("boom-phone", boom, 342, 600)
write("brake", brake, 624, 340)
write("brake-phone", brake, 342, 290)

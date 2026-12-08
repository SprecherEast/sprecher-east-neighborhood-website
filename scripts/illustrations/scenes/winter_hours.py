"""The City's drop-off sites on winter hours: the hours board at the gate of a drop-off site in the
snow, beside a big green bin and a neighbor carrying a box bundle in. No site is
drawn as a named place; the board says the weekday hours and the panel carries the closed days."""
from ..parts import *
from ..props import *

PPM = 118
GROUND = 760


def hours_board(x, y, ppm, w=4.3, h=2.7, lift=1.0):
    """The hours board on two posts, w by h metres, its bottom lift metres off the ground at (x, y):
    the heading and the open days and hours, in the City's blue and white."""
    bx0, by0 = x, y - (lift + h) * ppm
    bx1, by1 = x + w * ppm, y - lift * ppm
    g = ""
    for px in (x + .35 * ppm, x + (w - .35) * ppm):
        g += f'<rect x="{px - 7:g}" y="{by1 - 10:g}" width="14" height="{lift * ppm + 10:g}" fill="#8c96a8" {O}/>'
    g += f'<rect x="{bx0:g}" y="{by0:g}" width="{bx1 - bx0:g}" height="{by1 - by0:g}" rx="8" fill="#1e5a96" {O}/>'
    g += f'<rect x="{bx0 + 14:g}" y="{by0 + 14:g}" width="{bx1 - bx0 - 28:g}" height="{by1 - by0 - 28:g}" rx="4" fill="none" stroke="#ffffff" stroke-width="4"/>'
    rows = (("WINTER HOURS", 54), ("MON TUE THU FRI", 46), ("7:30 AM – 2:30 PM", 43))
    band = (by1 - by0 - 40) / len(rows)
    for i, (t, size) in enumerate(rows):
        y0 = by0 + 20 + i * band
        g += text_in(t, (bx0 + 24, y0, bx1 - 24, y0 + band), size, fill="#ffffff" if i != 2 else "#f2b632", role="lettering")
    # snow lying on the top of the board
    g += f'<path d="M{bx0 - 4:g},{by0 + 6:g} Q{bx0 + 40:g},{by0 - 18:g} {(bx0 + bx1) / 2:g},{by0 - 12:g} Q{bx1 - 40:g},{by0 - 20:g} {bx1 + 4:g},{by0 + 6:g} Z" fill="#ffffff" {O}/>'
    place("sign", bx0, by0 - 20, bx1, y, size=(lift + h) * ppm)
    return g


def fence(x0, x1, y, ppm, h=1.8):
    """A chain-link fence h metres tall along the back of the site."""
    top = y - h * ppm
    g = f'<rect x="{x0}" y="{top:g}" width="{x1 - x0}" height="{h * ppm:g}" fill="#c6cdd9" opacity=".35"/>'
    step = 26
    for k in range(int((x1 - x0) / step) + 1):
        xx = x0 + k * step
        g += f'<path d="M{xx},{top:g} l{step},{h * ppm:g} M{xx + step},{top:g} l{-step},{h * ppm:g}" stroke="#8c96a8" stroke-width="1.5"/>'
    for xx in range(int(x0), int(x1) + 1, 230):
        g += f'<rect x="{xx - 5}" y="{top - 6:g}" width="10" height="{h * ppm + 6:g}" fill="#8c96a8" {O}/>'
    g += f'<path d="M{x0},{top:g} L{x1},{top:g}" stroke="#8c96a8" stroke-width="6"/>'
    return g


def scene_winter_hours():
    b = backdrop(horizon=650, snow=True, edge=False)
    b += f'<rect x="-10" y="{GROUND}" width="1700" height="200" fill="#e9eef3" stroke="{NAVY}" stroke-width="{SW}"/>'
    b += tree(730, GROUND - 2.0 * PPM, h_tree(PPM, 3.2), c="#dfe8ee", d="#c5d3de")
    b += dumpster(535, GROUND - .2 * PPM, PPM)
    b += focal(hours_board(50, GROUND + 40, PPM), "the winter hours board")
    s = s_person(PPM, 1.74)
    b += person(620, GROUND + 80, s, shirt=RED, pants="#2b3556", skin=SKIN_LIGHT, hair="#5a3a22", hat="beanie", cap=BLUE, arm="reach")
    b += box_bundle(620 + 62 * s - .1 * PPM, GROUND + 80 - 120 * s, PPM, .62)
    flakes = ((120, 90), (260, 60), (380, 140), (520, 80), (700, 120), (860, 70), (640, 230), (300, 220), (900, 260))
    b += "".join(f'<circle cx="{x}" cy="{y}" r="5" fill="#ffffff" stroke="#c5d3de" stroke-width="1.5"/>' for x, y in flakes)
    b += panel(["Drop-off sites:", "winter hours"], ["Closed Wednesdays", "Closed weekends", "Through Fri., Apr. 9", "East: Sycamore Ave."])
    return b

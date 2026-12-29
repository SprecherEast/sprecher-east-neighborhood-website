"""The City of Madison's neighborhood grants (cityofmadison.com/dpced/planning/neighborhoods/grants, its 2027
guidelines, and its workshop slides, which ask applicants to reach out to staff by January 15): neighbors
paint a flower mural on the wall of a small park building, half of it still outlines waiting for paint.

A mural is a kind of project the source documents. Drawn from the photographs in the City's 2027 guidelines and
on its grants page: the low park building with a sloping white roof and blue end wall (the 2025 mural in Harvey
E. Schmidt Park), big flat petals between thick lines, and neighbors of all ages painting (the Eastmorland and
Bayview murals). The flowers are our own; no artist's mural is copied, and the building is no named place.
"""
import math

from ..parts import *
from ..props import s_person
from ..table import arm

PANEL = (["Neighborhood", "grants"], ["Email by Fri., Jan. 15", "Apply by Mon., Feb. 8", "5 or more neighbors", "About $25,000 in all"])
PPM = 195
GROUND = 716
PLUM, CORAL, SUN, TEAL, SKYB = "#8a3f8c", "#e8643c", "#f2b632", "#2f9a94", "#5aa7d6"


def flower(x, y, r, n, petal, eye, painted=True, turn=0, begun=()):
    """A mural flower: n flat petals in thick lines round an eye; unpainted, only its outlines on the white
    wall, but for the petals already `begun` in the petal colour."""
    line = f'stroke="{NAVY}" stroke-width="{6 if painted else 4}" stroke-linejoin="round"'
    g = "".join(f'<path transform="rotate({turn + 360 * k / n:.1f} {x} {y})" d="M{x},{y} C{x - r * .52:.1f},{y - r * .5:.1f} {x - r * .34:.1f},{y - r:.1f} {x},{y - r:.1f} C{x + r * .34:.1f},{y - r:.1f} {x + r * .52:.1f},{y - r * .5:.1f} {x},{y} Z" fill="{petal if painted or k in begun else "#fbf8f1"}" {line}/>' for k in range(n))
    return g + f'<circle cx="{x}" cy="{y}" r="{r * .24:.1f}" fill="{eye if painted else "#fbf8f1"}" {line}/>'


def leaf(x, y, h, turn, painted=True):
    line = f'stroke="{NAVY}" stroke-width="{6 if painted else 4}" stroke-linejoin="round"'
    return f'<path transform="rotate({turn} {x} {y})" d="M{x},{y} Q{x - h * .4:g},{y - h * .55:g} {x},{y - h} Q{x + h * .4:g},{y - h * .55:g} {x},{y} Z" fill="{"#4f9a55" if painted else "#fbf8f1"}" {line}/>'


def mural_wall(x0, x1, y0, y1, done):
    """The wall from (x0, y0) to (x1, y1): painted up to x = `done`, primed white with outlines beyond it."""
    g = f'<clipPath id="wall"><rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}"/></clipPath><g clip-path="url(#wall)"><rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}" fill="#fbf8f1"/>'
    g += f'<path d="M{x0},{y0} H{done} q34,60 -8,130 t10,140 t-18,120 L{done - 10},{y1} H{x0} Z" fill="{SKYB}"/>'
    for x, y, h, t in ((x0 + 150, y1 - 60, 120, -38), (x0 + 330, y0 + 170, 100, 160), (x0 + 60, y0 + 190, 100, 20), (x0 + 372, y1 - 20, 120, 24)):
        g += leaf(x, y, h, t)
    for x, y, r, n, p, e, t in ((x0 + 92, y0 + 92, 108, 8, CORAL, SUN, 10), (x0 + 262, y0 + 96, 92, 7, PLUM, SUN, 0), (x0 + 88, y1 - 118, 100, 7, SUN, CORAL, 14), (x0 + 252, y1 - 128, 112, 9, TEAL, CORAL, 6), (x0 + 398, y0 + 214, 88, 8, CORAL, PLUM, 4)):
        g += flower(x, y, r, n, p, e, True, t)
    for x, y, r, n, c, begun, t in ((done + 88, y0 + 86, 96, 8, CORAL, (5, 6), 8), (done + 60, y1 - 112, 100, 7, PLUM, (5, 6), 0), (done + 218, y0 + 236, 104, 9, SUN, (4, 5, 6), 12), (done + 214, y1 - 40, 84, 7, TEAL, (), 20)):
        g += flower(x, y, r, n, c, "", False, t, begun)
    return g + f'</g><rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}" fill="none" {O}/>'


def paint_can(x, y, c, w=44):
    """An open can of paint standing on the ground at (x, y), a drip down its side."""
    h = w * 1.05
    return (f'<path d="M{x - w / 2:g},{y - h:g} Q{x},{y - h - w * .9:g} {x + w / 2:g},{y - h:g}" fill="none" stroke="{NAVY}" stroke-width="3"/><rect x="{x - w / 2:g}" y="{y - h:g}" width="{w}" height="{h:g}" rx="3" fill="#c9d0dc" {O}/>'
            f'<ellipse cx="{x}" cy="{y - h:g}" rx="{w / 2:g}" ry="{w * .16:g}" fill="{c}" {O}/><path d="M{x - w * .2:g},{y - h + 5:g} v{h * .5:g} q5,8 10,0 v{-h * .42:g} Z" fill="{c}"/>')


def brush(x, y, tip, c):
    """A paint brush from a hand at (x, y) to its wet tip."""
    (tx, ty), k = tip, .62
    mx, my = x + (tx - x) * k, y + (ty - y) * k
    return outlined(f"M{x:.1f},{y:.1f} L{mx:.1f},{my:.1f}", "#c9a06a", 5, 2.5) + outlined(f"M{mx:.1f},{my:.1f} L{tx:.1f},{ty:.1f}", c, 10, 2.5)


def painter(x, y, s, hand, tip, c, shirt, skin, hair, long=False, child=False, side=1, idle=None):
    """A neighbor at the wall, seen from behind: one hand up with a brush whose tip is at `tip`."""
    g = person(x, y, s, shirt=shirt, pants="#2b3556", skin=skin, hair=hair, arm="none", back="long" if long else True, child=child)
    top = y - 158 * s
    g += arm(((x - side * 20 * s, top), (x - side * 32 * s, top + 32 * s), idle or (x - side * 28 * s, top + 60 * s)), shirt, skin, s)
    g += brush(*hand, tip, c)
    return g + arm(((x + side * 20 * s, top), ((x + side * 20 * s + hand[0]) / 2 + side * 14, (top + hand[1]) / 2 + 12), hand), shirt, skin, s)


def stepladder(x, y, h, w=128, steps=(.21, .43, .64)):
    """A yellow stepladder h pixels tall seen from its steps, standing at (x, y), the steps at shares of its height."""
    g = "".join(outlined(f"M{x + d * w / 2:g},{y} L{x + d * w * .3:g},{y - h}", "#e8b83b", 10) for d in (-1, 1))
    g += "".join(outlined(f"M{x - w * (.5 - .2 * t):g},{y - h * t:g} H{x + w * (.5 - .2 * t):g}", "#c9d0dc", 9) for t in steps)
    return g + f'<rect x="{x - w * .36:g}" y="{y - h - 8}" width="{w * .72:g}" height="16" rx="4" fill="#e8b83b" {O}/>'


def scene_mural():
    x0, x1, y0, y1, done = 138, 892, 214, 700, 560
    s, kid = s_person(PPM, 1.72), s_person(PPM, 1.22)
    b = backdrop(sky_top="#dcecf5", horizon=640, edge=False)
    b += tree(150, 640, 600) + tree(662, 640, 600, c="#7fb877", d="#5a9a62")
    b += f'<path d="M56,{y0 + 6} L{x0},{y0 - 8} V{y1} L56,{y1 - 26} Z" fill="#2f55a4" {O}/><rect x="80" y="330" width="34" height="52" fill="{GLASS}" {O}/>'
    b += mural_wall(x0, x1, y0, y1, done)
    b += f'<path d="M40,{y0 + 4} L{x0 - 6},{y0 - 34} L905,{y0 - 8} V{y0 + 22} L{x0 - 6},{y0 + 2} L40,{y0 + 36} Z" fill="#fbf8f1" {O}/>'
    place("mural", 40, y0 - 34, 905, y1)
    b = focal(b, "a flower mural on a park building")
    b += f'<path d="M-10,{y1 - 4} Q400,{y1 - 14} {W + 10},{y1} V{H + 10} H-10 Z" fill="#cfe3c9"/><path d="M56,{y1 - 26} L{x0},{y1 - 5} L{x1},{y1 - 8}" fill="none" stroke="{NAVY}" stroke-width="3"/>'
    b += f'<path d="M250,{y1 + 26} L880,{y1 + 20} L905,836 L206,848 Z" fill="#e9e1cf" {O}/>' + "".join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}"/>' for x, y, r, c in ((300, 800, 7, CORAL), (468, 822, 9, SKYB), (846, 808, 7, TEAL), (392, 752, 5, PLUM)))
    b += stepladder(676, 806, 244)
    b += painter(676, 652, s, (622, 356), (596, 322), CORAL, "#3f7f6b", SKIN_LIGHT, "#6b4b3a", side=-1)
    b += painter(478, 806, s, (540, 546), (584, 528), PLUM, "#d9a02f", SKIN_DARKEST, "#2a1d17", long=True)
    b += painter(338, 818, kid, (384, 642), (410, 606), TEAL, "#d9532f", SKIN_LIGHTEST, "#c98f4a", child=True)
    b += painter(826, 814, s_person(PPM, 1.6), (790, 560), (766, 524), SUN, "#4f6fb0", SKIN_DARK, "#8d9099", side=-1)
    b += paint_can(412, 834, TEAL) + paint_can(556, 832, PLUM) + paint_can(766, 830, SUN)
    return b + panel(*PANEL)

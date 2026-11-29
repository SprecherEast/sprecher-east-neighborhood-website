"""The neighborhood history page's picture, in two compositions for the owner to pick from. Both read
left to right as open farmland becoming a neighborhood, drawn only from what the sources confirm:
the Door Creek corridor and farm fields (the City's 1998 plan describes the area as mostly farmland
and open land, and the corridor as meadows and wooded hills), the interstate along the north edge
(I-94 is the north boundary), streets and homes (generic houses, none a named place), and Pinney
Library, which opened in March 2020 (`places.pinney_library`, reused exactly). No Door Creek Park
shelter (its opening is unconfirmed), no invented landmark, no private person.

One view throughout, an illustrated map: the ground is laid out in level rows (the interstate along the top,
then fields, the creek corridor, a street) and every building, car and tree stands upright on its row.
Left to right: level farm plots, the Door Creek corridor (creek, trees, a park lawn and trail), a street of
homes, Pinney Library. One scale for the houses, cars, trees and library. No people: at this scale they
would be too small to read on a phone."""
from ..parts import *
from ..places import pinney_library, PINNEY_W
from ..props import *

_O = f'stroke="{NAVY}" stroke-width="{SW}" stroke-linejoin="round"'
FIELD_A, FIELD_B, FIELD_C = "#d9c77a", "#9cc275", "#c8b06a"


def _highway(y0, y1, cars, ppm):
    """The interstate: a raised road across the canvas with a guard rail, and cars on it (4.6 m long)."""
    g = f'<rect x="-10" y="{y0}" width="1620" height="{y1 - y0}" fill="#8c96a8" {_O}/>'
    g += f'<line x1="-10" y1="{(y0 + y1) / 2:.0f}" x2="1610" y2="{(y0 + y1) / 2:.0f}" stroke="#fff" stroke-width="5" stroke-dasharray="40 30"/>'
    for cx, col, flip in cars:
        g += car(cx, y1 - 14, body=col, w=w_car(ppm), flip=flip)
    return g


def _house(x, y, ppm, wall="#e8d3a8", roof="#a9523a", w=8.0, flip=False):
    """A two-storey house of `w` metres of frontage, wall 5 m, roof to 7 m; its left corner at x, ground at y. Generic: no real address."""
    W, wh, rh = w * ppm, 5.0 * ppm, 2.0 * ppm
    g = f'<g><rect x="{x}" y="{y - wh}" width="{W:.1f}" height="{wh:.1f}" fill="{wall}" {_O}/>'
    g += f'<path d="M{x - .5 * ppm:.1f},{y - wh:.1f} L{x + W / 2:.1f},{y - wh - rh:.1f} L{x + W + .5 * ppm:.1f},{y - wh:.1f} Z" fill="{roof}" {_O}/>'
    g += f'<rect x="{x + W * .12:.1f}" y="{y - wh * .86:.1f}" width="{W * .2:.1f}" height="{wh * .3:.1f}" fill="{GLASS}" {_O}/>'
    g += f'<rect x="{x + W * .68:.1f}" y="{y - wh * .86:.1f}" width="{W * .2:.1f}" height="{wh * .3:.1f}" fill="{GLASS}" {_O}/>'
    g += f'<rect x="{x + W * .44:.1f}" y="{y - wh * .5:.1f}" width="{W * .14:.1f}" height="{wh * .5:.1f}" fill="#6b4b3a" {_O}/>'
    g += f'<rect x="{x + W * .1:.1f}" y="{y - wh * .42:.1f}" width="{W * .2:.1f}" height="{wh * .25:.1f}" fill="{GLASS}" {_O}/>'
    g += f'<rect x="{x + W * .72:.1f}" y="{y - wh * .42:.1f}" width="{W * .2:.1f}" height="{wh * .25:.1f}" fill="{GLASS}" {_O}/></g>'
    place("building", x - .5 * ppm, y - wh - rh, x + W + .5 * ppm, y, size=wh + rh, label="house")
    return g


def _plots(x0, x1, rows):
    """Level, rectangular farm plots between x0 and x1, one per (top, bottom, colour); each has its crop rows and the next is split from it by a ditch line."""
    g = ""
    for top, bot, col in rows:
        g += f'<rect x="{x0}" y="{top}" width="{x1 - x0}" height="{bot - top}" fill="{col}" {_O}/>'
        for yy in range(int(top) + 20, int(bot) - 8, 20):
            g += f'<line x1="{x0}" y1="{yy}" x2="{x1}" y2="{yy}" stroke="#8a7a3a" stroke-width="2" opacity=".5"/>'
    return g


def _creek(x, y0, y1, sway=14):
    """The Door Creek corridor's creek, a gentle ribbon running down the map beside the fields, from y0 to y1."""
    mid = (y0 + y1) / 2
    d = f"M{x},{y0} Q{x + sway},{(y0 + mid) / 2:.0f} {x},{mid:.0f} T{x},{y1}"
    return (f'<path d="{d}" fill="none" stroke="{NAVY}" stroke-width="30" stroke-linecap="round"/>'
            f'<path d="{d}" fill="none" stroke="#4f8fc0" stroke-width="24" stroke-linecap="round"/>'
            f'<path d="{d}" fill="none" stroke="#a9d3ea" stroke-width="8" stroke-linecap="round"/>')


def _street(x0, y0, y1):
    return (f'<rect x="{x0}" y="{y0}" width="{1610 - x0}" height="{y1 - y0}" fill="#b4bcc9" {_O}/>'
            f'<line x1="{x0}" y1="{(y0 + y1) / 2:.0f}" x2="1610" y2="{(y0 + y1) / 2:.0f}" stroke="#fff" stroke-width="4" stroke-dasharray="26 22"/>')


LIBRARY_M = 14.8   # the library's building is four storeys, about this many metres to its roof; the part draws brick to the top of the frame


def _library(x, y, ppm):
    """Pinney Library cut at its roof (the part draws its brick to the top of the frame, which would hide the interstate), with a parapet on top. Lettering off: at this scale it cannot be read on a phone."""
    top = y - LIBRARY_M * ppm
    x0, wid = x - 1.2 * ppm, (PINNEY_W + 4.2) * ppm
    g = f'<clipPath id="libclip"><rect x="{x0:.1f}" y="{top:.1f}" width="{wid:.1f}" height="{LIBRARY_M * ppm + 20:.1f}"/></clipPath>'
    g += f'<g clip-path="url(#libclip)">{pinney_library(x, y, ppm, lettering=False)}</g>'
    g += f'<rect x="{x0 - 4:.1f}" y="{top - 14:.1f}" width="{wid + 8:.1f}" height="16" fill="#9aa3b2" {_O}/>'
    return g


PANEL = (["Key dates"], ["1998: City plan", "2006: Town-City plan", "2012: Grandview area", "2027: Town joins City"])
PPM = 24
WALLS = ["#e8d3a8", "#d6e2f0", "#efd9d0", "#dfe8cf", "#f0e0b8"]
ROOFS = ["#a9523a", "#4a5a78", "#8a4a3a", "#5a6a4a", "#7a5a6a"]


def scene_history():
    ppm = PPM
    b = backdrop(horizon=330, edge=False)
    b += _highway(52, 120, [(400, "#4f8fc0", False), (640, "#d9532f", True), (780, "#e8b83b", False)], ppm)
    b += f'<rect x="-10" y="120" width="1620" height="780" fill="url(#gr)" stroke="{NAVY}" stroke-width="{SW}"/>'
    # level farm plots at the left, the creek corridor beside them with a trail and a few trees
    b += _plots(-10, 290, [(150, 320, FIELD_A), (330, 500, FIELD_B), (510, 680, FIELD_C), (690, 870, FIELD_A)])
    b += _creek(345, 120, 885)
    b += f'<path d="M372,885 Q440,760 410,700" stroke="{NAVY}" stroke-width="18" fill="none" stroke-linecap="round"/>'
    b += f'<path d="M372,885 Q440,760 410,700" stroke="#e3d9c3" stroke-width="12" fill="none" stroke-linecap="round"/>'
    for hx, hy in ((110, 335), (200, 515), (120, 695)):   # hedgerow trees on the plot boundaries
        b += tree(hx, hy, h_tree(ppm, 4.5))
    for ty, lx, rx in ((250, 285, 405), (440, 290, 400), (640, 283, None)):
        b += tree(lx, ty, h_tree(ppm, 5))
        if rx:
            b += tree(rx, ty + 90, h_tree(ppm, 4.5))
    # the street and the homes along it: a back row, then a front row, then the library
    b += _street(420, 770, 830)
    for i, hx in enumerate((440, 548, 656, 764)):
        b += _house(hx, 480, ppm, wall=WALLS[(i + 1) % 5], roof=ROOFS[(i + 2) % 5], w=4.5)
    for i, hx in enumerate((440, 548)):
        b += _house(hx, 640, ppm, wall=WALLS[i], roof=ROOFS[i], w=4.5)
    for i, hx in enumerate((434, 538)):
        b += _house(hx, 770, ppm, wall=WALLS[i + 2], roof=ROOFS[i + 2], w=4.5)
    b += _library(646, 770, ppm)
    focal_group("", "farmland becoming a neighborhood", 6)
    b += car(520, 815, body="#4f8fc0", w=w_car(ppm))
    b += car(800, 815, body="#e8b83b", w=w_car(ppm), flip=True)
    return b + panel(*PANEL)

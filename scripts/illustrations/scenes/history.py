"""The neighborhood history page's picture, in two compositions for the owner to pick from. Both read
left to right as open farmland becoming a neighborhood, drawn only from what the sources confirm:
the Door Creek corridor and farm fields (the City's 1998 plan describes the area as mostly farmland
and open land, and the corridor as meadows and wooded hills), the interstate along the north edge
(I-94 is the north boundary), streets and homes (generic houses, none a named place), and Pinney
Library, which opened in March 2020 (`places.pinney_library`, reused exactly). No Door Creek Park
shelter (its opening is unconfirmed), no invented landmark, no private person.

`history` (A): a level panorama. The interstate runs along the top edge, fields and the creek
corridor stand at the left, a street of homes in the middle, the library at the right.
`history_plan` (B): the land rises left to right. The interstate crosses the top edge, a field and
the creek corridor lie low at the left, homes step up the middle slope, the library sits at the right.

One scale in each. The houses, cars, people, trees and library share it."""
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


def _field(x0, y0, x1, y1, rows=6, slant=0, edge=0):
    """Farm field as stripes of crop and stubble, `rows` of them, each drawn with its crop rows; the rows lean by `slant` pixels and the right edge by `edge`."""
    g = ""
    h = (y1 - y0) / rows
    for i in range(rows):
        col = (FIELD_A, FIELD_B, FIELD_C)[i % 3]
        ya = y0 + i * h
        xa, xb = x1 + edge * i / rows, x1 + edge * (i + 1) / rows
        g += f'<path d="M{x0},{ya:.1f} L{xa:.1f},{ya + slant:.1f} L{xb:.1f},{ya + h + slant:.1f} L{x0},{ya + h:.1f} Z" fill="{col}" {_O}/>'
        for k in (1, 2, 3):
            yy = ya + h * k / 4
            g += f'<line x1="{x0}" y1="{yy:.1f}" x2="{(xa + xb) / 2:.1f}" y2="{yy + slant:.1f}" stroke="#8a7a3a" stroke-width="2" opacity=".55"/>'
    return g


def _creek(x0, x1, y0, y1):
    """The Door Creek corridor's creek: a blue ribbon across the ground, left to right."""
    return (f'<path d="M{x0},{y0} Q{(x0 + x1) / 2:.0f},{y0 - 26} {x1},{y1}" fill="none" stroke="#4f8fc0" stroke-width="22" stroke-linecap="round"/>'
            f'<path d="M{x0},{y0} Q{(x0 + x1) / 2:.0f},{y0 - 26} {x1},{y1}" fill="none" stroke="#a9d3ea" stroke-width="8" stroke-linecap="round"/>')


def _street(y0, y1):
    """A street across the canvas with its kerb line; no markings that state a place."""
    return (f'<rect x="-10" y="{y0}" width="1620" height="{y1 - y0}" fill="#b4bcc9" {_O}/>'
            f'<line x1="-10" y1="{(y0 + y1) / 2:.0f}" x2="1610" y2="{(y0 + y1) / 2:.0f}" stroke="#fff" stroke-width="4" stroke-dasharray="26 22"/>')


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
PPM = 30


def scene_history():
    ppm = PPM
    b = backdrop(horizon=330, edge=False)
    b += _highway(52, 120, [(220, "#4f8fc0", False), (520, "#d9532f", True), (740, "#e8b83b", False)], ppm)
    b += f'<rect x="-10" y="120" width="1620" height="780" fill="url(#gr)" stroke="{NAVY}" stroke-width="{SW}"/>'
    b += _field(-10, 520, 345, 790, rows=6, edge=-40)
    b += _creek(20, 330, 470, 520)
    for tx, th in ((60, 9), (170, 8), (290, 10)):
        b += tree(tx, 500, h_tree(ppm, th))
    b += _street(790, 850)
    b += _house(385, 790, ppm, w=6.0)
    b += _library(584, 790, ppm)
    b += car(520, 835, body="#4f8fc0", w=w_car(ppm))
    focal_group("", "farmland becoming a neighborhood", 4)
    b += person(150, 845, s_person(ppm, 1.7), shirt=RED, pants="#2b3556", skin=SKIN_DARKEST, arm="reach")
    b += person(215, 845, s_person(ppm, 1.65), shirt=BLUE, pants="#3b3f52", skin=SKIN_LIGHTEST, hair="#8a5a2b")
    return b + panel(*PANEL)


def scene_history_plan():
    ppm = 22
    b = backdrop(horizon=330, edge=False)
    b += _highway(52, 120, [(200, "#e8b83b", True), (560, "#4f8fc0", False)], ppm)
    b += f'<rect x="-10" y="120" width="1620" height="780" fill="url(#gr)" stroke="{NAVY}" stroke-width="{SW}"/>'
    # the row behind, left to right: field, homes, the library; in front the creek corridor and park open space with a path
    b += _field(-10, 180, 330, 640, rows=6, edge=-30)
    b += _creek(10, 330, 700, 730)
    for tx, th in ((60, 9), (150, 8), (250, 10)):
        b += tree(tx, 745, h_tree(ppm, th))
    b += _house(345, 640, ppm, w=6.0, wall="#d6e2f0", roof="#4a5a78")
    b += _house(480, 640, ppm, w=6.0, wall="#efd9d0", roof="#8a4a3a")
    b += _library(620, 640, ppm)
    focal_group("", "farmland becoming a neighborhood", 4)
    b += f'<path d="M-10,800 Q300,770 700,780 T1610,770 L1610,830 Q900,850 620,845 Q300,850 -10,860 Z" fill="#e3d9c3" {_O}/>'
    b += tree(440, 752, h_tree(ppm, 6))
    b += person(560, 820, s_person(ppm, 1.7), shirt=BLUE, pants="#3b3f52", skin=SKIN_LIGHTEST, hair="#8a5a2b", arm="reach")
    b += person(615, 825, s_person(ppm, 1.78), shirt="#e8b83b", pants="#2b3556", skin=SKIN_DARKEST)
    b += person(690, 826, s_person(ppm, 1.25, 15), shirt=RED, pants="#2b3556", skin=SKIN_LIGHTEST, hair="#8a5a2b", hr=15, child=True)
    return b + panel(*PANEL)

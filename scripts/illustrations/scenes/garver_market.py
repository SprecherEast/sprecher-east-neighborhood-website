"""The Dane County Farmers' Market in its winter home, Garver Feed Mill (dcfm.org, Winter Farmers'
Market: Saturdays, January 2 through April 3, 2027, 8:00 am to 12:00 pm). Two concepts:

- `garver_market`: on a snowy Saturday morning in the mill's brick hall, a farmer hands a neighbor a bag
  of bread across the stand. The stand is the subject: a long table
  under a red checked cloth, wooden crates of carrots and beets, honey, cheese and bread, which
  the market's page lists, as the stands in the photographs `places.garver_hall` names. The banner says
  what the market's rule is: only Wisconsin producers sell there.
- `garver_arrival`: neighbors with market bags at the mill's real front in the snow.
"""
from ..parts import *
from ..places import conifer, garver_front, garver_hall
from ..props import crate_front, s_person

PANEL = (["Winter market", "at Garver"], ["Sat., 8 a.m. to noon", "Jan. 2 to April 3", "3241 Garver Green", "Indoors, across town"])
PPM = 205          # the stand and the people
FLOOR = 690        # where the hall's wall meets the floor
WOOD, WOOD2 = "#cfa468", "#a87f48"
CLOTH = "#f7f1e6"   # the table top
LEAF, LEAF2 = "#4f8e56", "#6fae6c"
CRUST, SCORE = "#c67f3d", "#f0c98f"      # bread and the cuts in it


def leaves(x, y, h, n=3, c=LEAF):
    """A tuft of n leaves h pixels tall growing from (x, y)."""
    return "".join(f'<path d="M{x:g},{y:g} q{dx * .2:g},{-h * .7:g} {dx:g},{-h:g} q{8 - dx * .1:g},{h * .5:g} {-dx:g},{h:g} Z" fill="{c}" stroke="{NAVY}" stroke-width="2"/>'
                   for dx in (h * (.55 * (2 * k / (n - 1) - 1)) for k in range(n)))


def crate(x, y, w, h, fill):
    """A slatted wooden crate, its bottom left corner at (x, y), with `fill` drawn behind its front."""
    g = f'<rect x="{x + 6}" y="{y - h - 12}" width="{w - 12}" height="{h}" fill="{WOOD2}" {O}/>' + fill
    g += crate_front(x, y, w, h, WOOD, WOOD2, ".0f")
    return g + "".join(f'<rect x="{cx}" y="{y - h}" width="13" height="{h}" fill="{WOOD}" {O}/>' for cx in (x, x + w - 13))


def carrots(x, y, n, step):
    g = "".join(leaves(x + k * step, y - 34, 52, 3, LEAF2 if k % 2 else LEAF) for k in range(n))
    return g + "".join(f'<path d="M{x - 13 + k * step},{y - 36} q13,-12 26,0 L{x + 4 + k * step},{y + 34} l-8,0 Z" fill="#ee8434" {O}/>'
                       f'<path d="M{x - 7 + k * step},{y - 22} l9,0 M{x + k * step},{y - 10} l7,0" stroke="#c9641c" stroke-width="3"/>' for k in range(n))


def rounds(x, y, n, step, r, c, top):
    """A heaped row of round produce; `top` draws each one's stem or leaves."""
    g = ""
    for row, m in ((1, n - 1), (0, n)):
        for k in range(m):
            cx, cy = x + (k + row * .5) * step, y - row * r * 1.25
            g += top(cx, cy - r) + f'<circle cx="{cx:g}" cy="{cy:g}" r="{r}" fill="{c}" {O}/><circle cx="{cx - r * .35:g}" cy="{cy - r * .35:g}" r="{r * .22:g}" fill="#fff" opacity=".5"/>'
    return g


def honey(x, y):
    """A jar of honey standing on y, centred on x."""
    return (f'<rect x="{x - 21}" y="{y - 54}" width="42" height="54" rx="8" fill="#eda321" {O}/><rect x="{x - 17}" y="{y - 66}" width="34" height="14" rx="3" fill="#f5ede1" {O}/>'
            f'<rect x="{x - 14}" y="{y - 38}" width="28" height="20" fill="#fff4d6" stroke="{NAVY}" stroke-width="2"/>')


def cheese(x, y):
    """A wheel of cheese with a wedge cut out in front, its bottom left at (x, y)."""
    return (f'<path d="M{x},{y - 50} v36 a62,17 0 0 0 124,0 v-36 Z" fill="#e8b23a" {O}/><ellipse cx="{x + 62}" cy="{y - 50}" rx="62" ry="17" fill="#f7d774" {O}/>'
            f'<path d="M{x + 62},{y - 50} L{x + 38},{y - 34} V{y + 6} H{x + 92} V{y - 35} Z" fill="{CLOTH}"/>'      # the gap shows the table
            f'<path d="M{x + 62},{y - 50} L{x + 38},{y - 34} v36 L{x + 62},{y - 14} Z" fill="#fbe7a1" {O}/><path d="M{x + 62},{y - 50} L{x + 92},{y - 35} v36 L{x + 62},{y - 14} Z" fill="#f3d88a" {O}/>')


def loaf(x, base, shoulder, w, crown, cuts, cut, line):
    """A loaf standing on end, centred on x: w wide with straight sides from `base` up to `shoulder`, a
    crown above them, and a score `cut` pixels long and `line` thick at each height in `cuts`."""
    half = w // 2
    g = f'<path d="M{x - half},{base} V{shoulder} q{half},{-crown} {w},0 V{base} Z" fill="{CRUST}" {O}/>'
    return g + "".join(f'<path d="M{x - cut // 2},{cy} l{cut},{-(cut // 2)}" stroke="{SCORE}" stroke-width="{line}" stroke-linecap="round"/>' for cy in cuts)


def loaves(x, y):
    """Three loaves of bread in a low basket, its bottom left at (x, y)."""
    g = ""
    for k in range(3):
        cx = x + 28 + k * 30
        g += loaf(cx, y - 24, y - 92, 38, 34, [y - 88 + j * 20 for j in range(3)], 18, 5)
    return g + f'<path d="M{x},{y - 40} h116 l-9,40 h-98 Z" fill="{WOOD2}" {O}/><path d="M{x + 4},{y - 22} h108" stroke="{WOOD}" stroke-width="5" stroke-dasharray="14 8"/>'


def stand(x, y, w=3.0, h=.78):
    """The market stand: a table w by h metres on a red checked cloth, its front left foot at (x, y), the
    produce heaped along it and a paper banner across the cloth."""
    W_, top = w * PPM, y - h * PPM
    g = f'<ellipse cx="{x + W_ / 2:g}" cy="{y + 2}" rx="{W_ / 2 + 14:g}" ry="12" fill="#000" opacity=".16"/>'
    g += f'<path d="M{x + 14},{top - 26:g} H{x + W_ - 14:g} L{x + W_:g},{top:g} H{x} Z" fill="{CLOTH}" {O}/>'
    b = top - 6
    g += crate(x + 12, b, 150, 62, carrots(x + 42, b - 62, 5, 23))
    g += crate(x + 168, b, 124, 62, rounds(x + 194, b - 70, 3, 36, 20, "#8e2f56", lambda cx, cy: leaves(cx, cy + 4, 30)))
    g += "".join(honey(x + 315 + k * 45, b - 4) for k in range(2)) + honey(x + 337, b - 70)
    g += cheese(x + 384, b - 2)
    g += loaves(x + 497, b)
    c = f"cloth{x}"
    g += (f'<pattern id="{c}" width="36" height="36" patternUnits="userSpaceOnUse" x="{x}" y="{top:g}"><rect width="36" height="36" fill="#fff"/>'
          f'<rect width="18" height="36" fill="{RED}" opacity=".5"/><rect width="36" height="18" fill="{RED}" opacity=".5"/></pattern>')
    hem = W_ / 12
    g += f'<path d="M{x},{top:g} H{x + W_:g} V{y - 12} ' + f"q{-hem / 2:g},14 {-hem:g},0 " * 12 + f'Z" fill="url(#{c})" {O}/>'
    bx0, bx1, by0, by1 = x + 44, x + W_ - 44, top + 30, top + 118
    g += f'<rect x="{bx0:g}" y="{by0:g}" width="{bx1 - bx0:g}" height="{by1 - by0:g}" fill="{CREAM}" {O}/>'
    g += text_in("WISCONSIN FARMS", (bx0, by0, bx1, by1), 46, fill=GREEN, role="lettering")
    place("table", x, top - 170, x + W_, y, size=W_)
    return g


def bread_bag(x, y, skin):
    """A paper bag with a loaf in it, passed from hand to hand: its bottom centre at (x, y), the
    taker's hand (`skin`) closed on its side."""
    return (loaf(x, y - 50, y - 88, 24, 22, [y - 74], 12, 4) +
            f'<path d="M{x - 23},{y} L{x - 25},{y - 62} l8,5 8,-5 9,5 9,-5 8,5 8,-5 L{x + 23},{y} Z" fill="#f0e2c6" {O}/><circle cx="{x + 19}" cy="{y - 9}" r="11" fill="{skin}" {O}/>')


def market_bag(x, y, s=1.0):
    """A green market bag hanging from a hand at (x, y), two heads of greens showing at the top."""
    g = f'<g transform="translate({x},{y}) scale({s})"><path d="M-2,54 q-6,-22 8,-25 q8,-14 20,-4 q10,10 4,29 Z" fill="{LEAF}" {O}/>'
    g += f'<path d="M-32,52 q-6,-18 8,-20 q4,-14 18,-5 q12,8 4,25 Z" fill="{LEAF2}" {O}/>'
    g += f'<path d="M-22,48 Q-18,2 0,0 Q18,2 22,48" fill="none" stroke="{NAVY}" stroke-width="6"/>'
    return g + f'<path d="M-36,46 H36 L31,122 H-31 Z" fill="#3fae5a" {O}/></g>'


def in_hat(x, y, s, cap, **kw):
    """A neighbor in a knit hat with its bobble sitting on the crown. The shared beanie's bobble floats a
    little above the hat; pictures already published use it, so it stays as it is there."""
    o = f'stroke="{NAVY}" stroke-width="{SW / s:.2f}" stroke-linejoin="round"'
    return (person(x, y, s, **kw) + f'<g transform="translate({x},{y}) scale({s})"><circle cx="0" cy="-207" r="5" fill="{cap}" {o}/>'
            f'<path d="M-14,-191 Q-14,-205 0,-205 Q14,-205 14,-191 Z" fill="{cap}" {o}/><rect x="-16" y="-197" width="32" height="8" rx="3.5" fill="{cap}" {o}/></g>')


def scene_garver_market():
    s, y = s_person(PPM, 1.72), 826
    b = garver_hall(FLOOR)
    b += in_hat(255, 770, s, YEL, shirt=BLUE, pants=NAVY, skin=SKIN_DARKEST)
    b += person(581, 770, s_person(PPM, 1.66), shirt="#7d3c98", pants=NAVY, skin=SKIN_LIGHTEST, hair="#8a5a2b", arm="reach")
    b += focal(stand(48, y), "a farm stand at the winter market")
    b += in_hat(815, 846, s, BLUE, shirt=RED, pants="#2b3556", skin=SKIN_DARK, arm="reach", flip=True)
    b += market_bag(815 + 30 * s, 846 - 95 * s) + bread_bag(698, 628, SKIN_DARK)
    return b + panel(*PANEL)


def scene_garver_arrival():
    ppm, ground = 68, 742
    s = s_person(ppm, 1.72)
    b = backdrop(sky_top="#dfeaf3", horizon=ground, snow=True, edge=False)
    b += focal(garver_front(ground, ppm), "Garver Feed Mill")
    b += f'<rect x="-10" y="{ground}" width="{W + 20}" height="{H}" fill="#eef3f7" {O}/>'
    b += f'<path d="M150,{ground} H450 L560,{H} H90 Z" fill="#d5d3cd" stroke="{NAVY}" stroke-width="2"/>'
    b += conifer(480, ground + 14, 250, True) + conifer(880, ground + 14, 220, True)
    for x, y, shirt, skin, cap, flip in ((255, 800, RED, SKIN_LIGHTEST, BLUE, False), (400, 812, BLUE, SKIN_DARK, YEL, True), (345, 848, "#7d3c98", SKIN_DARKEST, GREEN, True), (480, 848, GREEN, SKIN_LIGHT, RED, True)):
        b += in_hat(x, y, s, cap, shirt=shirt, pants=NAVY, skin=skin, flip=flip)
        b += market_bag(x + 30 * s, y - 95 * s, ppm / PPM)
    return b + panel(*PANEL)

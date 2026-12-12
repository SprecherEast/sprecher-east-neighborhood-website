"""Pathways to 2050, the region's long-range transportation plan, told as its subject: a street with
a city bus and a cyclist in the bike lane under a big green overhead road sign that points the way
to 2050. One scale throughout; the sky in the top-left corner stays clear for the date badge. The
panel carries the meeting times."""
from ..parts import *
from ..props import s_person, h_tree

PANEL = (["Transportation", "plan meetings"], ["Mon., Jan. 25, 6 p.m.", "Wed., Jan. 27, noon", "Same session twice", "Register first"])
PPM = 62
ROAD = 760         # the near kerb of the road


def gantry(x0, x1, ppm):
    """An overhead sign on two posts 5.8 m tall, from x0 to x1, its panel reading PATHWAYS TO 2050
    with an arrow up, the way highway guide signs point ahead."""
    top = ROAD - 5.8 * ppm
    g = "".join(f'<rect x="{x - 9:g}" y="{top:g}" width="18" height="{ROAD - top:g}" fill="#9aa3b2" {O}/>' for x in (x0, x1))
    g += f'<rect x="{x0:g}" y="{top:g}" width="{x1 - x0:g}" height="16" fill="#9aa3b2" {O}/>'
    sx0, sx1 = x0 + 30, x1 - 30
    sy0, sy1 = top - 2.6 * ppm, top + 4
    place("road sign", sx0, sy0, sx1, sy1, size=sx1 - sx0)
    g += f'<rect x="{sx0:g}" y="{sy0:g}" width="{sx1 - sx0:g}" height="{sy1 - sy0:g}" rx="12" fill="#1f7a46" {O}/>'
    g += f'<rect x="{sx0 + 8:g}" y="{sy0 + 8:g}" width="{sx1 - sx0 - 16:g}" height="{sy1 - sy0 - 16:g}" rx="8" fill="none" stroke="#ffffff" stroke-width="5"/>'
    mid = (sy0 + sy1) / 2
    ax = sx1 - 70                                                          # arrow pointing ahead
    g += f'<path d="M{ax:g},{sy0 + 30:g} l30,38 l-18,0 l0,{sy1 - sy0 - 90:g} l-24,0 l0,{-(sy1 - sy0 - 90):g} l-18,0 Z" fill="#ffffff"/>'
    g += text_in("PATHWAYS", (sx0 + 24, sy0 + 18, ax - 46, mid + 2), 42, fill="#ffffff", role="lettering")
    g += text_in("TO 2050", (sx0 + 24, mid - 2, ax - 46, sy1 - 18), 42, fill="#ffffff", role="lettering")
    return g


def bus(x, y, ppm, length=12.2, flip=False):
    """A city bus seen from the side, `length` metres long, its wheels on y, front at the right."""
    L, Hh = length * ppm, 3.2 * ppm
    place("bus", x, y - Hh, x + L, y, size=L)
    g = f'<rect x="{x:g}" y="{y - Hh:g}" width="{L:g}" height="{Hh - .35 * ppm:g}" rx="14" fill="{RED}" {O}/>'
    g += f'<rect x="{x:g}" y="{y - .9 * ppm:g}" width="{L:g}" height="{.4 * ppm:g}" fill="#ffffff" opacity=".85"/>'
    n = 6
    for k in range(n):                                                     # side windows
        wx = x + .5 * ppm + k * (L - 2.2 * ppm) / n
        g += f'<rect x="{wx:g}" y="{y - Hh + .45 * ppm:g}" width="{(L - 2.2 * ppm) / n - 8:g}" height="{1.1 * ppm:g}" rx="4" fill="{GLASS}" {O}/>'
    g += f'<rect x="{x + L - 1.5 * ppm:g}" y="{y - Hh + .3 * ppm:g}" width="{1.3 * ppm:g}" height="{2.3 * ppm:g}" rx="6" fill="{GLASS}" {O}/>'  # front door
    g += f'<rect x="{x + L - 1.2 * ppm:g}" y="{y - Hh + .1 * ppm:g}" width="{1.0 * ppm:g}" height="{.22 * ppm:g}" fill="#111827"/>'
    for wx in (x + 2.2 * ppm, x + L - 2.7 * ppm):
        g += f'<circle cx="{wx:g}" cy="{y - .45 * ppm:g}" r="{.5 * ppm:g}" fill="#2b2b36" {O}/><circle cx="{wx:g}" cy="{y - .45 * ppm:g}" r="{.2 * ppm:g}" fill="#9aa3b2"/>'
    return g


def scene_pathways():
    b = f'<rect width="{W}" height="{H}" fill="#dceef7"/>'
    c = cloud(560, 120, 1.1) + cloud(820, 230, .8)
    c += f'<path d="M-10,{ROAD - 3.2 * PPM:g} L{SCENE_WIDTH + 10},{ROAD - 3.2 * PPM:g}" stroke="none"/>'
    c += tree(300, ROAD - 2.2 * PPM, h_tree(PPM, 3.0))
    c += f'<rect x="-10" y="{ROAD - 2.2 * PPM:g}" width="{SCENE_WIDTH + 20}" height="{2.2 * PPM:g}" fill="#cfe3c9" {O}/>'  # far verge
    c += f'<rect x="-10" y="{ROAD - .2 * PPM:g}" width="{SCENE_WIDTH + 20}" height="{H - ROAD + .2 * PPM + 10:g}" fill="#5b6270" {O}/>'  # road
    c += "".join(f'<rect x="{x}" y="{ROAD + 1.35 * PPM:g}" width="70" height="8" fill="#f2b632"/>' for x in range(10, SCENE_WIDTH, 120))
    c += f'<rect x="-10" y="{H - 1.2 * PPM:g}" width="{SCENE_WIDTH + 20}" height="{1.2 * PPM + 10:g}" fill="#2f7a3f" opacity=".85"/>'  # green bike lane
    c += focal_group(gantry(445, 905, PPM) + bus(150, ROAD + 1.1 * PPM, PPM), "the road sign over the bus", 2)
    c += bike(470, H - .3 * PPM, .75, shirt=YEL, helmet=RED, skin=SKIN_DARKEST)
    c += bike(640, H - .3 * PPM, .72, shirt=BLUE, helmet=YEL, skin=SKIN_LIGHTEST)
    return b + lowered(c, 1) + panel(*PANEL)

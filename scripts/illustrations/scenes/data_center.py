"""Madison's proposed data center rules: what a neighbor would see where a data center meets homes. The
long, low, windowless building with rows of cooling units on its roof and generators the size of trailers
in a fenced yard beside it is drawn from photographs of data centers near homes; no real building in
Madison is shown. The belt of trees between it and the homes is the buffer the rules ask for.
"""
from ..parts import *
from ..places import conifer
from ..props import *

PANEL = (["Data center", "rules"], ["A buffer from homes", "Planning vote: Jan. 11", "Public hearing: Jan. 12", "Draft may still change"])

RIB, RIB_LINE = "#e6ebef", "#b3bec8"                      # ribbed metal wall and its seams
BAND, BAND2 = "#3f7fae", "#356c95"                        # the blue band of cladding along the top
UNIT, UNIT2 = "#77818f", "#5b6472"                        # rooftop cooling units
YARD = "#3b4350"                                          # the yard's dark fence


def cooling_unit(x, y, w, h):
    """One rooftop cooling unit, its foot at y: a grey box with a fan guard on top and louvres on its face."""
    g = f'<rect x="{x + w * .14:g}" y="{y - h - 9:g}" width="{w * .72:g}" height="11" rx="3" fill="{UNIT2}" {O}/>'
    g += f'<rect x="{x}" y="{y - h:g}" width="{w}" height="{h}" fill="{UNIT}" {O}/>'
    return g + "".join(f'<path d="M{x + 8},{y - h + k:g} H{x + w - 8:g}" stroke="{NAVY}" stroke-width="3" opacity=".55"/>' for k in range(13, int(h) - 4, 10))


def generator(x, y, w, h):
    """A backup generator in its trailer-sized housing, its foot at y: louvres, a door, an exhaust stack."""
    g = f'<rect x="{x + w * .8:g}" y="{y - h - 40:g}" width="13" height="42" fill="{UNIT2}" {O}/>'
    g += f'<rect x="{x}" y="{y - h:g}" width="{w}" height="{h}" fill="#c3ccd5" {O}/>'
    g += "".join(f'<path d="M{x + 12},{y - h + k:g} H{x + w * .45:g}" stroke="{NAVY}" stroke-width="3" opacity=".6"/>' for k in range(18, int(h) - 10, 11))
    return g + f'<rect x="{x + w * .56:g}" y="{y - h * .78:g}" width="{w * .22:g}" height="{h * .78:g}" fill="#dfe5ea" {O}/>'


def pickets(x0, x1, y, h, step=26):
    """A dark metal picket fence h pixels tall, its foot at y: the yard behind it stays in view."""
    n = round((x1 - x0) / step)
    at = [x0 + (x1 - x0) * k / n for k in range(n + 1)]
    g = "".join(f'<path d="M{x:.1f},{y} V{y - h:g}" stroke="{YARD}" stroke-width="4"/>' for x in at)
    for t in (.16, .86):
        g += f'<path d="M{x0},{y - h * t:g} H{x1}" stroke="{YARD}" stroke-width="5"/>'
    return g + "".join(f'<rect x="{x - 5:.1f}" y="{y - h - 7:g}" width="10" height="{h + 7:g}" fill="{YARD}"/>' for x in (*at[::6], at[-1]))


def hall(x0, x1, top, base, units, unit):
    """The data hall seen square on: ribbed metal panels without windows, a blue band, a flat roof with a
    row of cooling units."""
    g = "".join(cooling_unit(x, top, *unit) for x in units)
    g += f'<rect x="{x0}" y="{top}" width="{x1 - x0}" height="{base - top}" fill="{RIB}" {O}/>'
    band = (base - top) * .3
    g += "".join(f'<path d="M{x},{top + band:g} V{base}" stroke="{RIB_LINE}" stroke-width="2.5"/>' for x in range(int(x0) + 16, int(x1), 16))
    g += f'<rect x="{x0}" y="{top}" width="{x1 - x0}" height="{band:g}" fill="{BAND}" {O}/>'
    g += "".join(f'<path d="M{x},{top + 3} V{top + band:g}" stroke="{BAND2}" stroke-width="2.5"/>' for x in range(int(x0) + 16, int(x1), 16))
    g += "".join(f'<path d="M{x},{top} V{base}" stroke="{NAVY}" stroke-width="2.5" opacity=".7"/>' for x in range(int(x0) + 144, int(x1) - 40, 144))
    return g + f'<rect x="{x0}" y="{top - 9}" width="{x1 - x0 + 7}" height="13" fill="{TRIM}" {O}/>'


def two_storey(x, y, w, wall, roof):
    """The gable end of a two-storey house, its bottom left corner at (x, y): scenery beside the buffer."""
    h, r = w * .92, w * .46
    g = f'<rect x="{x}" y="{y - h:g}" width="{w}" height="{h:g}" fill="{wall}" {O}/>'
    g += f'<path d="M{x},{y - h:g} L{x + w / 2:g},{y - h - r:g} L{x + w},{y - h:g} Z" fill="{wall}" {O}/>'
    g += "".join(f'<path d="M{x + 3},{v:g} h{w - 6}" stroke="{NAVY}" stroke-width="1.5" opacity=".16"/>' for v in range(int(y - h) + 14, int(y) - 4, 14))
    ridge = f'M{x - w * .1:g},{y - h + w * .06:g} L{x + w / 2:g},{y - h - r:g} L{x + w * 1.1:g},{y - h + w * .06:g}'
    g += outlined(ridge, roof, 20, 3, ' fill="none" stroke-linejoin="miter"')
    g += f'<path d="M{x - w * .1:g},{y - h + w * .06 - 13:g} L{x + w / 2:g},{y - h - r - 13:g} L{x + w * 1.1:g},{y - h + w * .06 - 13:g} L{x + w * 1.06:g},{y - h + w * .06 + 1:g} L{x + w / 2:g},{y - h - r + 3:g} L{x - w * .06:g},{y - h + w * .06 + 1:g} Z" fill="#fff" {O}/>'
    k = w / 10
    for a, b in ((1.5, 8.2), (6.1, 8.2), (6.1, 3.9)):
        g += window(x + a * k, y - b * k, x + (a + 2.4) * k, y - (b - 2.5) * k, frame=5, bar=3, fmt=".1f")
    return g + f'<rect x="{x + 1.6 * k:g}" y="{y - 4.3 * k:g}" width="{2.3 * k:g}" height="{4.3 * k:g}" fill="{PINE}" {O}/><circle cx="{x + 3.4 * k:g}" cy="{y - 2 * k:g}" r="4" fill="{YEL}" {O}/>'


def grove(trees):
    """Evergreens, back row first, as (x, foot, height)."""
    g = ""
    for x, y, h in trees:
        place("tree", x - .21 * h, y - 1.12 * h, x + .21 * h, y + 6, size=1.12 * h)
        g += conifer(x, y, h, snow=True)
    return g


def winter_sky():
    return ('<defs><linearGradient id="winter" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe0ec"/><stop offset="1" stop-color="#f1f5f8"/></linearGradient></defs>'
            f'<rect width="{W}" height="{H}" fill="url(#winter)"/>')


def sidewalk(y0, y1, gate):
    """A cleared sidewalk across the snow, with its joints; `gate` is where a front walk opens onto it."""
    g = f'<rect x="-10" y="{y0}" width="{W + 20}" height="{y1 - y0}" fill="{SNOW3}" {O}/>'
    g += "".join(f'<path d="M{x},{y0 + 2} L{x - 14},{y1 - 2}" stroke="{NAVY}" stroke-width="2.5" opacity=".45"/>' for x in range(70, W + 20, 120))
    return g + f'<path d="M{gate[0] + 2.5},{y0} H{gate[1] - 2.5}" stroke="{SNOW3}" stroke-width="7"/>'


def scene_data_center():
    """Side on: the data center and its yard, a deep belt of trees, then a home with its lights on."""
    ground = 690
    b = winter_sky() + cloud(250, 110, 1.0) + cloud(690, 190, .9)
    place("building", -10, 198, 492, ground + 44, size=ground - 198, bleed="sides", label="data center")
    b += focal(hall(-10, 484, 256, ground, (-40, 49, 138, 227, 316, 405), (66, 46)), "data center")
    b += f'<rect x="-10" y="{ground - 6}" width="{W + 20}" height="{H - ground + 20}" fill="{SNOW}" {O}/>'
    b += "".join(generator(x, ground + 28, 138, 100) for x in (18, 172, 326)) + pickets(-10, 484, ground + 44, 72, 27.4)
    b += two_storey(738, ground, 152, "#d8c29a", "#6e5546")
    place("building", 722, ground - 222, 905, ground, size=222, label="house")
    b += grove(((560, 692, 222), (670, 692, 214), (615, 748, 240)))
    b += f'<path d="M763,{ground} H797 L812,792 H749 Z" fill="{SNOW3}" {O}/>'      # the cleared walk to the front door
    b += sidewalk(792, 850, (749, 812))
    return b + panel(*PANEL)

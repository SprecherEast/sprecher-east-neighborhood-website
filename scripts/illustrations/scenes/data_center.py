"""Madison's proposed data center rules: what a neighbor would see where a data center meets homes. The
long, low, windowless building with a row of cooling units on its roof and a yard of generators beside it
is drawn from photographs of data centers near homes; no real building in Madison is shown. The rules ask
for a distance from homes (500 feet for the largest); the belt of trees stands for it, as in the aerial
photograph. The rules also ask for a solid wall around mechanical equipment and
generators, so a low solid screen stands on the roof and a low block wall around the yard, not the open roof
and fence of the photographs: both are kept low enough to show the machines that tell a data center from a
warehouse. The name on the building says what it is, and is no company's.
Photographs: NPR, "Data centers are eyesores", Dec. 12, 2026 (wwno.org): a hall in Sterling, Virginia, and
an aerial view of one beside a trail. Rules and dates: the City of Madison's data center page, its news
release of Nov. 20, 2026, its public meeting slides of Oct. 27, 2026 and the proposal's legislative file.
"""
from ..parts import *
from ..places import brick_lines, conifer
from ..props import *

PANEL = (["Data center", "rules"], ["A buffer from homes", "Planning vote: Jan. 11", "Public hearing: Jan. 12", "Draft may still change"])

RIB, RIB_LINE = "#e6ebef", "#b3bec8"                      # ribbed metal wall and its seams
BAND, BAND2 = "#3f7fae", "#356c95"                        # the blue band of cladding along the top
UNIT, UNIT2 = "#77818f", "#5b6472"                        # rooftop cooling units
BLOCK, JOINT = "#cdbfa9", "#a8987f"                       # the yard's concrete block wall and its joints


def louvres(x0, x1, ys, ink):
    """The louvres on a machine's housing: a dark line from x0 to x1 at each of `ys`, `ink` its opacity."""
    return "".join(f'<path d="M{x0},{v:g} H{x1:g}" stroke="{NAVY}" stroke-width="3" opacity="{ink:g}"/>' for v in ys)


def cooling_unit(x, y, w, h):
    """One rooftop cooling unit, its foot at y: a grey box with a fan guard on top and louvres on its face."""
    g = f'<rect x="{x + w * .14:g}" y="{y - h - 9:g}" width="{w * .72:g}" height="11" rx="3" fill="{UNIT2}" {O}/>'
    g += f'<rect x="{x}" y="{y - h:g}" width="{w}" height="{h}" fill="{UNIT}" {O}/>'
    return g + louvres(x + 8, x + w - 8, range(int(y - h) + 13, int(y) - 4, 10), .55)


def ribs(x0, x1, y0, y1, color):
    """The ribs of a stretch of metal cladding, from y0 down to y1."""
    return "".join(f'<path d="M{x},{y0:g} V{y1:g}" stroke="{color}" stroke-width="2.5"/>' for x in range(int(x0) + 16, int(x1), 16))


def generator(x, y, w, h):
    """A backup generator in its trailer-sized housing, its foot at y: louvres, a radiator fan and
    an exhaust stack, all in the upper part that shows above the yard wall."""
    g = f'<rect x="{x + w * .8:g}" y="{y - h - 40:g}" width="13" height="42" fill="{UNIT2}" {O}/>'
    g += f'<rect x="{x}" y="{y - h:g}" width="{w}" height="{h}" fill="#c3ccd5" {O}/>'
    g += louvres(x + 12, x + w * .4, range(int(y - h) + 18, int(y) - 10, 11), .6)
    cx, cy, r = x + w * .71, y - h + 47, 30
    g += f'<circle cx="{cx:g}" cy="{cy:g}" r="{r}" fill="{UNIT}" {O}/>'
    g += "".join(f'<path d="M{cx - dx * r * .8:g},{cy - dy * r * .8:g} L{cx + dx * r * .8:g},{cy + dy * r * .8:g}" stroke="{NAVY}" stroke-width="3" opacity=".7"/>' for dx, dy in ((1, 0), (0, 1), (.7, .7), (.7, -.7)))
    return g + f'<circle cx="{cx:g}" cy="{cy:g}" r="7" fill="#dfe5ea" {O}/>'


def yard_wall(x0, x1, y, h, bay=164):
    """A solid concrete block wall h pixels tall, its foot at y, with a pier at every bay back from its right
    end and snow on its cap: what stands behind it shows only above it."""
    g = f'<rect x="{x0}" y="{y - h}" width="{x1 - x0}" height="{h}" fill="{BLOCK}"/>'
    g += brick_lines(x0, y - h + 8, x1 - x0, h - 8, JOINT, step=24, off=48)
    g += f'<rect x="{x0}" y="{y - h}" width="{x1 - x0}" height="{h}" fill="none" {O}/>'
    for x in range(x1, x0, -bay):
        g += f'<rect x="{x - 22}" y="{y - h}" width="22" height="{h}" fill="{BLOCK}" {O}/>'
    return g + f'<rect x="{x0}" y="{y - h - 12}" width="{x1 - x0 + 5}" height="14" rx="4" fill="#fff" {O}/>'


def roof_screen(x0, x1, y, h):
    """A solid screen h pixels tall along the roof, its foot at y: ribbed like the hall, with a cap."""
    g = f'<rect x="{x0}" y="{y - h}" width="{x1 - x0}" height="{h}" fill="{RIB}" {O}/>' + ribs(x0, x1, y - h + 3, y, RIB_LINE)
    return g + f'<rect x="{x0}" y="{y - h - 5}" width="{x1 - x0 + 5}" height="9" fill="{TRIM}" {O}/>'


def hall(x0, x1, top, base, units, unit, screen, name):
    """The data hall seen square on: ribbed metal panels without windows, a blue band with the building's
    `name`, a flat roof with a row of cooling units behind a solid screen of the given height."""
    g = "".join(cooling_unit(x, top, *unit) for x in units) + roof_screen(x0, x1 - 6, top, screen)
    g += f'<rect x="{x0}" y="{top}" width="{x1 - x0}" height="{base - top}" fill="{RIB}" {O}/>'
    band = top + (base - top) * .33
    g += ribs(x0, x1, band, base, RIB_LINE)
    g += f'<rect x="{x0}" y="{top}" width="{x1 - x0}" height="{band - top:g}" fill="{BAND}" {O}/>' + ribs(x0, x1, top + 3, band, BAND2)
    g += "".join(f'<path d="M{x},{band:g} V{base}" stroke="{NAVY}" stroke-width="2.5" opacity=".7"/>' for x in range(int(x0) + 144, int(x1) - 40, 144))
    g += f'<rect x="{x0}" y="{top - 9}" width="{x1 - x0 + 7}" height="13" fill="{TRIM}" {O}/>'
    return g + text_in(name, (0, top + 4, x1, band), 66, fill="#fff", role="lettering")


def two_storey(x, y, w, wall, roof):
    """The gable end of a two-storey house, its bottom left corner at (x, y): scenery beside the buffer."""
    h, r, eave = w * .92, w * .46, 20
    place("building", x - w * .1 - eave * .65, y - h - r - eave, x + w * 1.1 + eave * .65, y, size=h + r, label="house")
    g = f'<rect x="{x}" y="{y - h:g}" width="{w}" height="{h:g}" fill="{wall}" {O}/>'
    g += f'<path d="M{x},{y - h:g} L{x + w / 2:g},{y - h - r:g} L{x + w},{y - h:g} Z" fill="{wall}" {O}/>'
    g += "".join(f'<path d="M{x + 3},{v:g} h{w - 6}" stroke="{NAVY}" stroke-width="1.5" opacity=".16"/>' for v in range(int(y - h) + 14, int(y) - 4, 14))
    ridge = f'M{x - w * .1:g},{y - h + w * .06:g} L{x + w / 2:g},{y - h - r:g} L{x + w * 1.1:g},{y - h + w * .06:g}'
    g += outlined(ridge, roof, eave, 3, ' fill="none" stroke-linejoin="miter"')
    g += f'<path d="M{x - w * .1:g},{y - h + w * .06 - 13:g} L{x + w / 2:g},{y - h - r - 13:g} L{x + w * 1.1:g},{y - h + w * .06 - 13:g} L{x + w * 1.06:g},{y - h + w * .06 + 1:g} L{x + w / 2:g},{y - h - r + 3:g} L{x - w * .06:g},{y - h + w * .06 + 1:g} Z" fill="#fff" {O}/>'
    k = w / 10
    for a, b in ((1.5, 8.2), (6.1, 8.2), (6.1, 3.9)):
        g += window(x + a * k, y - b * k, x + (a + 2.4) * k, y - (b - 2.5) * k, frame=5, bar=3, fmt=".1f")
    return g + f'<rect x="{x + 1.6 * k:g}" y="{y - 4.3 * k:g}" width="{2.3 * k:g}" height="{4.3 * k:g}" fill="{PINE}" {O}/><circle cx="{x + 3.4 * k:g}" cy="{y - 2 * k:g}" r="4" fill="{YEL}" {O}/>'


def grove(trees):
    """Evergreens, back row first, as (x, foot, size)."""
    return "".join(conifer(x, y, h, snow=True, measured=True) for x, y, h in trees)


def sidewalk(y0, y1, gate):
    """A cleared sidewalk across the snow, with its joints; `gate` is where a front walk opens onto it."""
    g = f'<rect x="-10" y="{y0}" width="{W + 20}" height="{y1 - y0}" fill="{SNOW3}" {O}/>'
    g += "".join(f'<path d="M{x},{y0 + 2} L{x - 14},{y1 - 2}" stroke="{NAVY}" stroke-width="2.5" opacity=".45"/>' for x in range(70, W + 20, 120))
    return g + f'<path d="M{gate[0] + 2.5},{y0} H{gate[1] - 2.5}" stroke="{SNOW3}" stroke-width="7"/>'


def scene_data_center():
    """Side on: the data center and its yard, a deep belt of trees, then a home with its lights on."""
    ground = 690
    b = winter_sky("#cfe0ec") + cloud(250, 110, 1.0) + cloud(690, 190, .9)
    place("building", -10, 176, 492, ground + 44, size=ground - 176, bleed="sides", label="data center")
    b += focal(hall(-10, 484, 256, ground, (-40, 49, 138, 227, 316, 405), (66, 68), 22, "Data Center"), "data center")
    b += f'<rect x="-10" y="{ground - 6}" width="{W + 20}" height="{H - ground + 20}" fill="{SNOW}" {O}/>'
    b += "".join(generator(x, ground + 28, 138, 152) for x in (18, 172, 326)) + yard_wall(-10, 484, ground + 44, 56)
    b += two_storey(724, ground, 152, "#d8c29a", "#6e5546")
    b += grove(((552, 692, 222), (660, 692, 214), (606, 748, 240)))
    b += f'<path d="M749,{ground} H783 L798,792 H735 Z" fill="{SNOW3}" {O}/>'      # the cleared walk to the front door
    b += sidewalk(792, 850, (735, 798))
    return b + panel(*PANEL)

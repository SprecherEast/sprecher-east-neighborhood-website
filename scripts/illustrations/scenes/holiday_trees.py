"""Holiday tree collection, from the City of Madison Streets Division's release of Dec. 28, 2026, "How to
Have Your Holiday Tree Collected". Two concepts, one moment each:

- `tree_truck`: on a snowy January morning a City crew member lifts a bare holiday tree into the back of
  the tan collection truck. The truck is drawn from the Streets Division's photographs of a holiday tree
  in the hopper (its releases on tree collection, cityofmadison.com/node/25075 and node/15739): the tan
  body, the open brown hopper with its packer arms, the red and white strip, the two yellow cart lifters,
  the round lights. No maker's name, fleet number or plate is drawn.
- `tree_terrace`: a neighbor drags a bare tree over the snow to the terrace in front of home. The house is
  the kind in the Streets Division's own picture of a Madison street: one storey, red siding, white trim.
"""
import math

from ..parts import *
from ..props import cut_fir, s_person

PANEL = (["Holiday tree", "collection"], ["Round 1: Mon., Jan. 4", "Round 2: Tue., Jan. 19", "Out by 6:30 a.m.", "No stand or lights", "No tree bag"])
TAN, TAN2, TAN3 = "#c3a988", "#a98f6f", "#8a7156"
SNOW, SNOW2, STREET = "#f3f7fa", "#dfe9f1", "#aeb7c2"
HI_VIS = "#c8dc3c"


def snowfall(points, r=5):
    return "".join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff" stroke="#c5d3de" stroke-width="1.5"/>' for x, y in points)


def bare_tree(x, y, h):
    """A street tree in winter, h pixels tall, its foot at (x, y): scenery, too far back to share the scale."""
    place("tree", x - .36 * h, y - h, x + .36 * h, y, bleed="sides")
    g = f'<g fill="none" stroke="#7b6656" stroke-linecap="round"><path d="M{x},{y} V{y - .55 * h:g}" stroke-width="{h * .045:.1f}"/>'
    for dx, a, b in ((-.26, .4, .86), (.27, .45, .9), (-.13, .52, 1), (.12, .54, .98), (-.33, .52, .7), (.34, .54, .74)):
        g += f'<path d="M{x},{y - a * h:g} Q{x + dx * h * .4:g},{y - (a + b) / 2 * h:g} {x + dx * h:g},{y - b * h:g}" stroke-width="{h * .022:.1f}"/>'
    return g + '</g>'


def truck_back(cx, y, ppm, w=2.5):
    """The back of the City's collection truck, w metres wide, standing on y and centred on cx."""
    m = lambda v: v * ppm
    X = lambda v: cx + m(v)
    Y = lambda v: y - m(v)
    box = lambda a, b, c, d, fill, rx=0: f'<rect x="{X(a):.1f}" y="{Y(d):.1f}" width="{m(c - a):.1f}" height="{m(d - b):.1f}" rx="{rx}" fill="{fill}" {O}/>'
    poly = lambda pts, fill: f'<path d="M{" L".join(f"{X(a):.1f},{Y(b):.1f}" for a, b in pts)} Z" fill="{fill}" {O}/>'
    lamp = lambda a, b, c, r=.075: f'<circle cx="{X(a):.1f}" cy="{Y(b):.1f}" r="{m(r):.1f}" fill="{c}" {O}/>'
    pipe = lambda d, c, t: f'<path d="{d}" fill="none" stroke="{NAVY}" stroke-width="{t + 6}"/><path d="{d}" fill="none" stroke="{c}" stroke-width="{t}"/>'
    g = f'<ellipse cx="{cx}" cy="{y + 2}" rx="{m(w) * .56:g}" ry="14" fill="#000" opacity=".18"/>'
    g += "".join(box(a, 0, a + .42, .75, "#1a2033", 10) for a in (-1.08, .66))
    g += poly([(-1.1, 2.75), (1.1, 2.75), (.98, 3.4), (-.98, 3.4)], "#e4ddd0")                  # the upper tailgate
    g += "".join(lamp(a, 3.2, c) for a, c in ((-.8, "#f0a030"), (-.56, RED), (-.2, RED), (0, RED), (.2, RED), (.56, RED), (.8, "#f0a030")))
    g += box(-1.25, 2.42, 1.25, 2.82, TAN, 4)
    g += "".join(pipe(f"M{X(a):.1f},{Y(2.4):.1f} L{X(a * .92):.1f},{Y(3.4):.1f}", TAN, 9) for a in (-.38, .38))
    g += box(-1.25, .82, 1.25, 2.42, TAN)                                                        # the frame around the hopper
    g += poly([(-1.08, .9), (1.08, .9), (1.08, 2.3), (-1.08, 2.3)], "#4a3a2e")                   # inside: dark, side walls lighter
    g += "".join(poly([(d * 1.08, .9), (d * .82, 1.12), (d * .82, 2.18), (d * 1.08, 2.3)], TAN3) for d in (-1, 1))
    g += box(-.72, 1.86, .72, 2.06, "#6d5947", 6)                                                # the packer and its two arms
    g += "".join(poly([(a - .1, 2.12), (a + .1, 2.12), (a + .06, 1.5), (a - .06, 1.5)], "#7f6954") + lamp(a, 2.0, TAN2, .06) for a in (-.5, .5))
    g += "".join(f'<rect x="{X(-1.25 + k * .25):.1f}" y="{Y(2.42):.1f}" width="{m(.25):.1f}" height="{m(.09):.1f}" fill="{"#c63d2c" if k % 2 == 0 else "#fff"}"/>' for k in range(10))
    g += box(-1.25, 2.33, 1.25, 2.42, "none")
    g += "".join(pipe(f"M{X(d * 1.25):.1f},{Y(2.3):.1f} q{d * 24},4 {d * 24},24 v44 q0,18 {-d * 24},22", "#fff", 6) for d in (-1, 1))   # grab rails
    g += box(-1.25, .42, 1.25, .86, TAN) + box(-1.25, .82, 1.25, .95, "#3b3f49")                 # the light bar and the sill
    g += "".join(lamp(d * a, .62, c) for d in (-1, 1) for a, c in ((1.08, "#f0a030"), (.88, "#c63d2c"), (.7, "#efe6d2")))
    for a in (-.38, .38):                                                                        # the yellow cart lifters
        g += box(a - .2, .5, a + .2, .84, "#e2aa35", 3) + box(a - .12, .56, a + .12, .84, "#6b7280", 3) + box(a - .24, .28, a + .24, .5, "#f0bb45", 3)
    g += "".join(box(d * 1.3 - .07, .2, d * 1.3 + .07, 1.1, TAN2, 3) for d in (-1, 1)) + box(-1.37, .16, 1.37, .27, TAN2, 6)
    place("truck back", X(-1.37), Y(3.4), X(1.37), y, size=m(w))
    return g


def scene_tree_truck():
    p, y = 200, 830
    b = (f'<defs><linearGradient id="dawn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe0ec"/><stop offset="1" stop-color="#f4f1ea"/></linearGradient></defs>'
         f'<rect width="{W}" height="{H}" fill="url(#dawn)"/>')
    b += f'<path d="M-10,560 Q300,520 600,545 T{W + 10},540 V{H} H-10 Z" fill="{SNOW2}" {O}/>'
    b += "".join(bare_tree(x, 590, h) for x, h in ((52, 430), (150, 270)))
    b += f'<path d="M-10,582 Q120,574 260,584 T{W + 10},580 V{H + 10} H-10 Z" fill="{SNOW}" {O}/>'
    b += f'<path d="M430,585 H760 L{W - 250},{H + 5} H-160 Z" fill="{STREET}" {O}/>'             # the street, plowed
    s, wx, wy = s_person(p, 1.76), 200, y + 14
    end, turn = (263, 639), 66                                                                   # the sawn end, and the trunk's lean
    on_trunk = lambda d: (end[0] + d * math.sin(math.radians(turn)), end[1] - d * math.cos(math.radians(turn)))
    c = truck_back(620, y, p)
    c += person(wx, wy, s, shirt=HI_VIS, pants="#2b3556", skin=SKIN_DARK, hat="knit", cap="#e8772e", arm="none")
    c += cut_fir(*end, p, 2.1, turn, trunk=.3)
    b += focal_group(c, "a crew member lifting a tree into the City's truck", 3)
    b += "".join(f'<path d="M{wx - e * s:.1f},{wy + v * s:.1f} Q{wx},{wy + (v + 5) * s:.1f} {wx + e * s:.1f},{wy + v * s:.1f}" fill="none" stroke="#eef2f6" stroke-width="11"/>' for v, e in ((-140, 20.4), (-116, 19.4)))
    for shoulder, d in ((-18, 45), (22, 82)):                                                    # both gloved hands on the trunk
        (x0, y0), (x1, y1) = (wx + shoulder * s, wy - 156 * s), on_trunk(d)
        arm = f'd="M{x0:.1f},{y0:.1f} L{x1:.1f},{y1:.1f}" stroke-linecap="round"'
        b += f'<path {arm} stroke="{NAVY}" stroke-width="{15 * s:.1f}"/><path {arm} stroke="{HI_VIS}" stroke-width="{10.5 * s:.1f}"/><circle cx="{x1:.1f}" cy="{y1:.1f}" r="13" fill="#e8772e" {O}/>'
    b += snowfall(((60, 90), (160, 200), (250, 70), (330, 250), (120, 330), (900, 120), (870, 60), (300, 150), (40, 450), (230, 400)))
    return b + panel(*PANEL)


def ranch_house(x, y, k):
    """A one-storey Madison ranch house, k pixels a metre, its left foot at (x, y): scenery across the lawn."""
    r = lambda a, b, w, h, f: f'<rect x="{x + a * k:.1f}" y="{y - (b + h) * k:.1f}" width="{w * k:.1f}" height="{h * k:.1f}" fill="{f}" {O}/>'
    g = r(0, 0, 13, 2.6, "#a5433a") + "".join(f'<path d="M{x + i * .3 * k:.1f},{y} v{-2.6 * k:.1f}" stroke="#8c352d" stroke-width="2"/>' for i in range(1, 43))
    g += f'<path d="M{x - .5 * k},{y - 2.6 * k} L{x + 1.4 * k},{y - 4.3 * k} H{x + 13 * k} V{y - 2.6 * k} Z" fill="#6f747d" {O}/>'
    g += f'<path d="M{x - .35 * k},{y - 2.75 * k} L{x + 1.4 * k},{y - 4.42 * k} H{x + 13 * k} V{y - 3.05 * k} ' + "q-90,18 -180,0 " * 6 + f'Z" fill="#fff" {O}/>'
    for a, w in ((.8, 2.4), (6.6, 1.5)):
        g += r(a - .12, .88, w + .24, 1.34, "#fbf8f1") + r(a, 1.0, w, 1.1, "#f6d98a") + f'<path d="M{x + (a + w / 2) * k:.1f},{y - 2.1 * k:.1f} v{1.1 * k:.1f}" stroke="#fbf8f1" stroke-width="7"/>'
    return g + r(4.2, 0, 1.24, 2.22, "#fbf8f1") + r(4.32, 0, 1.0, 2.1, "#2f4a3a") + f'<circle cx="{x + 5.15 * k:.1f}" cy="{y - k:.1f}" r="5" fill="{YEL}" {O}/>'


def scene_tree_terrace():
    p, y = 215, 800
    b = f'<rect width="{W}" height="{H}" fill="#dbe7f0"/>' + bare_tree(730, 560, 470) + bare_tree(-6, 560, 420)
    place("building", 40, 130, 905, 560, bleed=True, label="house")
    b += f'<rect x="-10" y="560" width="{W + 20}" height="{H}" fill="{SNOW}" {O}/>' + ranch_house(120, 562, 92)
    b += f'<path d="M508,562 h110 L640,690 H470 Z" fill="#d3d8de" {O}/><rect x="-10" y="690" width="{W + 20}" height="34" fill="#d3d8de" {O}/>'   # the walk, the sidewalk
    b += f'<rect x="-10" y="828" width="{W + 20}" height="16" fill="#dfe3e8" {O}/><rect x="-10" y="844" width="{W + 20}" height="70" fill="{STREET}" {O}/>'
    s = s_person(p, 1.7)
    b += '<ellipse cx="660" cy="779" rx="140" ry="12" fill="#000" opacity=".12"/>'
    c = cut_fir(292 + 62 * s, y - 126 * s, p, 2.0, 117) + person(292, y, s, shirt="#7d3c98", pants=NAVY, skin=SKIN_LIGHT, hat="knit", cap=BLUE, arm="reach")
    b += focal_group(c, "a neighbor setting a holiday tree out on the terrace", 2)
    return b + snowfall(((60, 60), (210, 110), (420, 50), (640, 90), (870, 60), (760, 150), (330, 150))) + panel(*PANEL)

"""Thanksgiving week on the news page, one scene in one place. Two concepts for the post's new picture:

- `thanksgiving_table`: at home, a family passes the potatoes along the dinner table while one of them
  carves the turkey. After photographs of real Thanksgiving tables on Wikimedia Commons ("Our (Almost
  Traditional) Thanksgiving Dinner": the white cloth with a striped runner, the red curtains, the bow-back
  wooden chairs, the red candle; "2021 roast turkey": the bird on greens).
- `thanksgiving_bags`: a volunteer carries one more bag to the rows of packed Thanksgiving groceries in a
  gym. After the Goodman Community Center's photograph of its Thanksgiving baskets
  (goodmancenter.org/food-security): rows of brown paper bags with handles, maroon wall pads, tall windows.

The closures stay in the panel, word for word as published: no cart or calendar belongs in either room.
"""
from ..parts import *
from ..props import s_person

PANEL = (["Happy", "Thanksgiving"], ["No pickup Thu., Fri.", "Fri. moves to Mon.", "Drop-offs closed", "Libraries closed"])
PPM = 250
WOOD = "#a8713f"     # the dining chairs


def at_table(x, edge, s, shirt, skin, hair, hidden=122, hr=13, bun=False, long=False, kind="person"):
    """Someone behind a table whose far edge is at `edge`: head and shirt, the rest hidden by the table drawn
    next. `hidden` is how much of them, in person() units, is below that edge (more when seated)."""
    o = f'stroke="{NAVY}" stroke-width="{SW / s:.2f}" stroke-linejoin="round"'
    y = edge + hidden * s
    g = f'<g transform="translate({x},{y:.1f}) scale({s:.3f})">'
    if long: g += f'<path d="M-17,-194 Q0,-214 17,-194 L20,-160 Q0,-150 -20,-160 Z" fill="{hair}" {o}/>'
    if bun: g += f'<circle cx="0" cy="-209" r="8" fill="{hair}" {o}/>'
    g += person_torso(shirt, o, hem=-hidden + 24) + person_head(skin, hair, hr, o) + '</g>'
    place(kind, x - 26 * s, y - 208 * s, x + 26 * s, edge, size=(193 + hr) * s)
    return g


def arm(points, shirt, skin, s):
    """A sleeve through `points`, shoulder first, with a hand at the last one."""
    return limb("M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in points), shirt, (*points[-1], round(6.4 * s, 1), skin), s=.86 * s, fmt=".1f", join=True)


def chair_back(x, y, w=104, h=120):
    """The bowed back of a wooden dining chair, its middle at x, standing up h pixels from y."""
    bow = f'M{x - w / 2:g},{y} V{y - h * .55:g} Q{x - w / 2:g},{y - h:g} {x},{y - h:g} Q{x + w / 2:g},{y - h:g} {x + w / 2:g},{y - h * .55:g} V{y}'
    g = "".join(f'<path d="M{x + k * w / 5:g},{y} V{y - h * .9:g}" stroke="#8a5a30" stroke-width="6"/>' for k in (-1.5, -.5, .5, 1.5))
    return g + outlined(bow, WOOD, 10)


def near_side(x, floor, ppm, shirt, skin, hair, reach):
    """Someone on a dining chair on our side of the table, seen from behind, the chair's feet at `floor`:
    the left hand goes to `reach` on the table, the right one is in front of them, out of sight."""
    s = s_person(ppm, 1.7)
    seat = floor - .46 * ppm
    top = seat - 112 * s                                     # the crown of the head
    o = f'stroke="{NAVY}" stroke-width="{SW / s:.2f}" stroke-linejoin="round"'
    g = arm(((x - 20 * s, top + 54 * s), (x - 38 * s, top + 74 * s), reach), shirt, skin, s)
    g += "".join(f'<rect x="{x + d * 26 - 12:g}" y="{seat:g}" width="24" height="{floor - seat - 8:g}" fill="#2b3556" {O}/><ellipse cx="{x + d * 26:g}" cy="{floor - 8:g}" rx="17" ry="8" fill="#2b2b36" {O}/>' for d in (-1, 1))
    g += f'<g transform="translate({x},{top + 206 * s:.1f}) scale({s:.3f})">' + person_torso(shirt, o, hem=-98, shade=False)
    g += f'<rect x="-6" y="-182" width="12" height="14" fill="{skin}" {o}/><circle cx="-13" cy="-189" r="3.5" fill="{skin}" {o}/><circle cx="13" cy="-189" r="3.5" fill="{skin}" {o}/><circle cx="0" cy="-191" r="13" fill="{hair}" {o}/></g>'
    g += f'<rect x="{x - 60}" y="{seat - 6:g}" width="120" height="18" rx="6" fill="{WOOD}" {O}/>' + "".join(outlined(f"M{x + d * 50},{seat + 10:g} L{x + d * 56},{floor}", WOOD, 10) for d in (-1, 1))
    g += chair_back(x, seat - 4, 112, .5 * ppm)
    place("person", x - 62, top, x + 62, floor + 4, size=209 * s)
    return g


def bowl(x, y, w, fill, c="#fff", heap=.3):
    """A serving bowl w pixels wide, its foot at (x, y), heaped with food."""
    r, h = w / 2, w * .42
    return (f'<path d="M{x - r * .92:g},{y - h:g} Q{x - r * .5:g},{y - h - w * heap:g} {x:g},{y - h - w * heap * .8:g} Q{x + r * .55:g},{y - h - w * heap:g} {x + r * .92:g},{y - h:g} Z" fill="{fill}" {O}/>'
            f'<path d="M{x - r:g},{y - h:g} H{x + r:g} Q{x + r * .85:g},{y:g} {x + r * .35:g},{y:g} H{x - r * .35:g} Q{x - r * .85:g},{y:g} {x - r:g},{y - h:g} Z" fill="{c}" {O}/>')


def pumpkin_pie(x, y, w):
    """A pumpkin pie in its dish, w pixels wide, its middle at (x, y), seen a little from above."""
    r = w / 2
    g = f'<path d="M{x - r:g},{y} L{x - r * .8:g},{y + w * .2:g} Q{x},{y + w * .27:g} {x + r * .8:g},{y + w * .2:g} L{x + r:g},{y} Z" fill="#e8edf2" {O}/>'
    g += f'<ellipse cx="{x}" cy="{y}" rx="{r:g}" ry="{w * .19:g}" fill="#dba45c" {O}/><ellipse cx="{x}" cy="{y}" rx="{r * .8:g}" ry="{w * .135:g}" fill="#cf6f22" stroke="#a9551a" stroke-width="2.5"/>'
    return g + f'<path d="M{x - 41},{y + 3} q-3,-13 9,-13 q8,-12 16,0 q12,0 9,13 q-17,7 -34,0 Z" fill="#fffaf0" {O}/>'


def plate(x, y, w=92):
    return f'<ellipse cx="{x}" cy="{y}" rx="{w / 2}" ry="{w * .15:g}" fill="#fff" {O}/><ellipse cx="{x}" cy="{y}" rx="{w * .32:g}" ry="{w * .085:g}" fill="none" stroke="#c9b38c" stroke-width="2.5"/>'


def dining_room(floor):
    """A warm wall with a tall window: red curtains, an autumn tree outside."""
    g = f'<rect width="{W}" height="{floor}" fill="#f1dfc0"/><rect x="-10" y="{floor - 150}" width="{W + 20}" height="150" fill="#e3c99f" {O}/><rect x="-10" y="{floor - 158}" width="{W + 20}" height="14" fill="{TRIM}" {O}/>'
    g += f'<rect x="-10" y="{floor}" width="{W + 20}" height="{H - floor + 10}" fill="#b98554" {O}/>' + "".join(f'<path d="M-10,{y} H{W + 10}" stroke="#a06f42" stroke-width="3"/>' for y in (floor + 42, floor + 96))
    x0, x1, y0, y1 = 190, 610, 76, 430
    g += window(x0, y0, x1, y1, mullion_grid=(1, 1), sashes=False, frame=14, glass="#cfe4ee") + f'<clipPath id="pane"><rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}"/></clipPath>'
    g += f'<g clip-path="url(#pane)"><path d="M{x0},{y1 - 60} H{x1} V{y1} H{x0} Z" fill="#c9cf9a"/><rect x="428" y="230" width="20" height="170" fill="#7a5638"/>' + "".join(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{c}"/>' for cx, cy, r, c in ((438, 170, 74, "#d98a3c"), (384, 214, 50, "#e6a93f"), (494, 214, 52, "#c4562f"), (420, 136, 40, "#e6a93f"))) + '</g>'
    g += outlined(f"M{(x0 + x1) / 2:g},{y0 - 1} V{y1 + 1} M{x0 - 1},{(y0 + y1) / 2:g} H{x1 + 1}", TRIM, 9, extra="")
    for d, x in ((1, x0 - 44), (-1, x1 + 44)):                                          # a curtain at each side, tied back
        g += f'<path d="M{x},{y0 - 24} H{x + d * 128} Q{x + d * 112},{y0 + 150} {x + d * 44},{y0 + 226} Q{x + d * 66},{y1 - 50} {x + d * 60},{y1 + 34} H{x} Z" fill="#a8322e" {O}/>'
        g += "".join(f'<path d="M{x + d * a},{y0 - 20} Q{x + d * a * .95},{y0 + 130} {x + d * (14 + a * .22):g},{y0 + 222}" fill="none" stroke="#84231f" stroke-width="4"/>' for a in (34, 66, 98)) + f'<rect x="{min(x, x + d * 50)}" y="{y0 + 218}" width="50" height="15" rx="6" fill="{YEL}" {O}/>'
    g += f'<rect x="{x0 - 66}" y="{y0 - 34}" width="{x1 - x0 + 132}" height="13" rx="6" fill="#8a5a30" {O}/>'
    place("window", x0 - 66, y0 - 34, x1 + 66, y1 + 34)
    return g


def scene_thanksgiving_table():
    far, near, s, kid = 545, 672, s_person(PPM, 1.7), s_person(PPM, 1.3, 15)
    b = dining_room(690)
    b += outlined(f"M126,{far - 20} V{far + 76}", WOOD, 10)                                      # her chair's post, beside the table
    b += chair_back(178, far) + chair_back(392, far) + chair_back(596, far, 92, 96)
    b += at_table(178, far, s, "#3f7f6b", SKIN_LIGHTEST, "#cfd2d8", bun=True)
    b += at_table(392, far, s, "#4f6fb0", SKIN_DARK, "#2a1d17")
    b += at_table(596, far, kid, "#e0a030", SKIN_DARK, "#2a1d17", hidden=130, hr=15, kind="child")
    b += at_table(756, far, s_person(PPM, 1.72), "#8a3f6e", SKIN_LIGHT, "#5a3524", hidden=93, long=True)
    # the table: a white cloth to the floor, a striped runner along it
    c = f'<ellipse cx="475" cy="836" rx="392" ry="13" fill="#000" opacity=".18"/><path d="M104,{near} L118,834 q29,10 59,0 ' + 't59,0 ' * 11 + f'L846,{near} Z" fill="#f3ece0" {O}/>'
    c += "".join(f'<path d="M{x},{near + 14} l{(x - 475) * -.02:.1f},140" stroke="#dccfb8" stroke-width="4"/>' for x in range(150, 830, 62))
    c += f'<path d="M150,{far} H800 L850,{near} H100 Z" fill="#fffaf0" {O}/>'
    c += "".join(f'<path d="M{150 - 50 * a:g},{far + 127 * a:g} H{800 + 50 * a:g} L{800 + 50 * z:g},{far + 127 * z:g} H{150 - 50 * z:g} Z" fill="{f}"/>' for a, z, f in ((.46, .54, "#8f2f2b"), (.54, .6, "#e2c27a"), (.6, .7, "#5f7f4f"), (.7, .76, "#e2c27a"), (.76, .84, "#8f2f2b")))
    place("table", 100, far - 60, 850, 846, size=742)
    b += focal(c, "the Thanksgiving table")
    b += plate(206, 568, 84) + plate(372, 568, 84) + plate(536, 566, 70)
    b += bowl(196, 648, 100, "#a3203a", GLASS, .16) + pumpkin_pie(318, 624, 116) + bowl(570, 640, 78, "#5f8f4a", "#fff", .24)
    b += f'<rect x="256" y="556" width="24" height="52" rx="4" fill="#b8322c" {O}/><path d="M268,556 q-11,-14 0,-30 q11,16 0,30 Z" fill="{YEL}" {O}/>'
    b += roast_turkey(720, 642, .9, full=True)
    # the moment: the potatoes go from hand to hand, the beans and the pie are served, the turkey is carved
    b += arm(((178 - 21 * s, far - 36 * s), (124, 520), (160, 566)), "#3f7f6b", SKIN_LIGHTEST, s)
    b += bowl(285, 520, 96, "#f7e9bd", "#4f8fc0", .3)
    b += arm(((178 + 21 * s, far - 36 * s), (232, 520), (243, 494)), "#3f7f6b", SKIN_LIGHTEST, s) + arm(((392 - 21 * s, far - 36 * s), (338, 520), (327, 494)), "#4f6fb0", SKIN_DARK, s)
    b += arm(((392 + 21 * s, far - 36 * s), (440, 512), (400, 556)), "#4f6fb0", SKIN_DARK, s)
    b += outlined("M556,566 L574,604", "#c9a06a", 7)
    b += arm(((596 - 21 * kid, far - 28 * kid), (554, 528), (554, 562)), "#e0a030", SKIN_DARK, kid) + arm(((596 + 21 * kid, far - 28 * kid), (640, 526), (622, 550)), "#e0a030", SKIN_DARK, kid)
    ty = far - 65 * s
    b += outlined("M692,524 L706,578", "#c9d0dc", 4, 2.5)
    b += f'<path d="M797,523 L748,555 Q731,566 725,583 Q748,579 762,569 L805,537 Z" fill="#e6ebf2" {O}/>' + limb("M792,534 L816,516", "#6b4b3a")
    b += arm(((756 - 21 * s, ty), (680, 472), (690, 518)), "#8a3f6e", SKIN_LIGHT, s) + arm(((756 + 21 * s, ty), (840, 472), (808, 520)), "#8a3f6e", SKIN_LIGHT, s)
    b += f'<path d="M349,603 L317,611 L333,630 Z" fill="#c9d0dc" {O}/>' + outlined("M357,599 L342,614", "#c9d0dc", 5, 2.5)   # a pie server
    b += near_side(474, 850, 268, "#5d7a4a", SKIN_DARKEST, "#8d9099", (360, 596))
    return b + panel(*PANEL)


def grocery_bag(x, y, w, fill=""):
    """A brown paper bag with two handles, w pixels wide, its bottom left corner at (x, y), `fill` showing at the top."""
    h = w * 1.18
    g = fill + outlined(f"M{x + w * .3:g},{y - h:g} q{w * .2:g},{-w * .42:g} {w * .4:g},0", "#c99b62", 5, 2.5)
    g += f'<rect x="{x}" y="{y - h:g}" width="{w}" height="{h:g}" fill="#cfa36c" {O}/><path d="M{x + w * .78:g},{y - h:g} V{y}" stroke="#a97f4c" stroke-width="3"/><path d="M{x},{y - h * .86:g} H{x + w}" stroke="#a97f4c" stroke-width="3"/>'
    return g


def groceries(x, y, w, k):
    """What shows above a bag's rim: bread and greens, corn cans, a squash or oranges."""
    top = y - w * 1.18
    if k == 0: return f'<path d="M{x + 14},{top + 10:g} v-40 q16,-22 32,0 v40 Z" fill="#c67f3d" {O}/><path d="M{x + w - 34},{top + 10:g} q-20,-34 -6,-52 q16,8 14,52 Z M{x + w - 30},{top + 10:g} q0,-38 22,-46 q6,22 -12,46 Z" fill="#4f8e56" {O}/>'
    if k == 1: return "".join(f'<rect x="{x + 12 + j * 34}" y="{top - 24:g}" width="30" height="40" rx="4" fill="{c}" {O}/><rect x="{x + 12 + j * 34}" y="{top - 14:g}" width="30" height="12" fill="#fff4d6"/>' for j, c in enumerate((RED, "#4f8e56")))
    return "".join(f'<circle cx="{x + cx}" cy="{top - cy:g}" r="16" fill="#ee9a34" {O}/>' for cx, cy in ((26, 4), (58, 4), (42, 22)))


def scene_thanksgiving_bags():
    s = s_person(PPM, 1.72)
    b = f'<rect width="{W}" height="700" fill="#efe6d2"/><rect x="-10" y="430" width="{W + 20}" height="200" fill="#7d2f38" {O}/>' + "".join(f'<path d="M{x},430 V630" stroke="#62232b" stroke-width="4"/>' for x in range(60, W, 120))
    for x in (60, 330, 600):
        b += f'<rect x="{x}" y="56" width="200" height="300" fill="#d6e9f1" stroke="{NAVY}" stroke-width="12"/><path d="M{x + 100},56 V356 M{x},156 H{x + 200} M{x},256 H{x + 200}" stroke="{NAVY}" stroke-width="7"/>'
        place("window", x, 56, x + 200, 356)
    b += f'<rect x="-10" y="630" width="{W + 20}" height="280" fill="#d9ae74" {O}/><path d="M-10,700 H{W + 10} M-10,790 H{W + 10}" stroke="#c39255" stroke-width="4"/>'
    c = "".join(grocery_bag(x, 690, 84) for x in range(408, 880, 96))                             # rows of packed bags on the gym floor
    c += "".join(grocery_bag(x, 772, 98, groceries(x, 772, 98, k % 3)) for k, x in enumerate(range(364, 860, 112)))
    c += "".join(grocery_bag(x, 858, 114, groceries(x, 858, 114, (k + 1) % 3)) for k, x in enumerate(range(318, 820, 130)))
    place("bags", 318, 555, 905, 858)
    b += focal(c, "rows of packed Thanksgiving bags")
    x, y = 172, 838                                          # a neighbor carries one more over
    b += person(x, y, s, shirt="#3f7f6b", pants="#2b3556", skin=SKIN_LIGHT, hair="#5a3524", arm="none") + grocery_bag(x - 54, y - 76 * s, 108, groceries(x - 54, y - 76 * s, 108, 0))
    for d in (-1, 1):
        b += arm(((x + d * 21 * s, y - 156 * s), (x + d * 74, y - 116 * s), (x + d * 46, y - 86 * s)), "#3f7f6b", SKIN_LIGHT, s)
    return b + panel(*PANEL)

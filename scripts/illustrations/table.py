"""People seated or sharing a meal: someone behind a table or on our side of it, a spectator in the
seats, an arm that reaches, dining chairs, and what is served."""
from .parts import *
from .props import s_person

WOOD, WOOD2 = "#a8713f", "#8a5a30"     # the dining chairs: frame and slats


def long_hair(hair, o):
    """Hair to the shoulders of someone facing us, in person() units, drawn before the shirt and the head."""
    return f'<path d="M-17,-194 Q0,-214 17,-194 L20,-160 Q0,-150 -20,-160 Z" fill="{hair}" {o}/>'


def at_table(x, edge, s, shirt, skin, hair, hidden=122, hr=13, bun=False, long=False, kind="person"):
    """Someone behind a table whose far edge is at `edge`: head and shirt, the rest hidden by the table drawn
    next. `hidden` is how much of them, in person() units, is below that edge (more when seated)."""
    o = f'stroke="{NAVY}" stroke-width="{SW / s:.2f}" stroke-linejoin="round"'
    y = edge + hidden * s
    g = f'<g transform="translate({x},{y:.1f}) scale({s:.3f})">'
    if long: g += long_hair(hair, o)
    if bun: g += f'<circle cx="0" cy="-209" r="8" fill="{hair}" {o}/>'
    g += person_torso(shirt, o, hem=-hidden + 24) + person_head(skin, hair, hr, o) + '</g>'
    place(kind, x - 26 * s, y - 208 * s, x + 26 * s, edge, size=(193 + hr) * s)
    return g


def arm(points, shirt, skin, s):
    """A sleeve through `points`, shoulder first, with a hand at the last one."""
    return limb("M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in points), shirt, (*points[-1], round(6.4 * s, 1), skin), s=.86 * s, fmt=".1f", join=True)


def spectator(x, crown, s, shirt, skin, hair, long=False, hand=None, kind="person", hr=13):
    """Someone in the seats, seen from behind, the top of the head at `crown`; `hand` is a point one arm is raised to."""
    o = f'stroke="{NAVY}" stroke-width="{SW / s:.2f}" stroke-linejoin="round"'
    y = crown + 205 * s
    g = f'<g transform="translate({x},{y:.1f}) scale({s:.3f})">' + person_back(shirt, skin, hair, o, hem=-60, long=long) + '</g>'
    if hand: g += arm(((x + 19 * s, y - 158 * s), ((x + 19 * s + hand[0]) / 2 + 16, (y - 158 * s + hand[1]) / 2 + 10), hand), shirt, skin, s)
    place(kind, x - 26 * s, crown, x + 26 * s, H, size=208 * s)
    return g


def neighbor(x, crown, s, shirt, skin, hair, style="short"):
    """Someone in the seats, seen from behind. `style`: "short", "long", "bun", "curls", "bald" (a bare
    patch on the crown) or "wrap" (a head wrap in the colour `hair`)."""
    o = f'stroke="{NAVY}" stroke-width="{SW / s:.2f}" stroke-linejoin="round"'
    g = spectator(x, crown, s, shirt, skin, hair, style == "long")
    top = {"bun": f'<circle cx="0" cy="-209" r="7.5" fill="{hair}" {o}/>',
           "curls": f'<path d="M-15,-176 q-8,-5 -4,-12 q-7,-8 1,-14 q0,-9 9,-8 q9,-8 18,0 q9,-1 9,8 q8,6 1,14 q4,7 -4,12 q-15,7 -30,0 Z" fill="{hair}" {o}/>',
           "bald": f'<ellipse cx="0" cy="-198" rx="8.5" ry="4.8" fill="{skin}"/>',
           "wrap": f'<path d="M-15,-183 Q-19,-206 0,-209 Q19,-206 15,-183 Q0,-176 -15,-183 Z" fill="{hair}" {o}/><path d="M-15,-190 Q0,-198 15,-186 M-12,-200 Q3,-205 14,-196" fill="none" stroke="{NAVY}" stroke-width="{1.8 / s * 1.35:.2f}"/>'}.get(style, "")
    return g + (f'<g transform="translate({x},{crown + 205 * s:.1f}) scale({s:.3f})">{top}</g>' if top else "")


def chair_back(x, y, w=104, h=120, frame=WOOD, slats=WOOD2):
    """The bowed back of a dining chair, its middle at x, standing up h pixels from y."""
    bow = f'M{x - w / 2:g},{y} V{y - h * .55:g} Q{x - w / 2:g},{y - h:g} {x},{y - h:g} Q{x + w / 2:g},{y - h:g} {x + w / 2:g},{y - h * .55:g} V{y}'
    g = "".join(f'<path d="M{x + k * w / 5:g},{y} V{y - h * .9:g}" stroke="{slats}" stroke-width="6"/>' for k in (-1.5, -.5, .5, 1.5))
    return g + outlined(bow, frame, 10)


def near_side(x, floor, ppm, shirt, skin, hair, reach, long=False, frame=WOOD, slats=WOOD2, elbow=(38, 74)):
    """Someone on a dining chair on our side of the table, seen from behind, the chair's feet at `floor`:
    the left hand goes to `reach` on the table, the right one is in front of them, out of sight. `elbow` is
    how far out from the middle and down from the crown the left elbow bends, in person() units."""
    s = s_person(ppm, 1.7)
    seat = floor - .46 * ppm
    top = seat - 112 * s                                     # the crown of the head
    o = f'stroke="{NAVY}" stroke-width="{SW / s:.2f}" stroke-linejoin="round"'
    g = arm(((x - 20 * s, top + 54 * s), (x - elbow[0] * s, top + elbow[1] * s), reach), shirt, skin, s)
    g += "".join(f'<rect x="{x + d * 26 - 12:g}" y="{seat:g}" width="24" height="{floor - seat - 8:g}" fill="{JEANS}" {O}/><ellipse cx="{x + d * 26:g}" cy="{floor - 8:g}" rx="17" ry="8" fill="{SHOE}" {O}/>' for d in (-1, 1))
    g += f'<g transform="translate({x},{top + 206 * s:.1f}) scale({s:.3f})">' + person_back(shirt, skin, hair, o, long=long) + '</g>'
    g += f'<rect x="{x - 60}" y="{seat - 6:g}" width="120" height="18" rx="6" fill="{frame}" {O}/>' + "".join(outlined(f"M{x + d * 50},{seat + 10:g} L{x + d * 56},{floor}", frame, 10) for d in (-1, 1))
    g += chair_back(x, seat - 4, 112, .5 * ppm, frame, slats)
    place("person", x - 62, top, x + 62, floor + 4, size=209 * s)
    return g


def bowl(x, y, w, fill, c="#fff", heap=.3):
    """A serving bowl w pixels wide, its foot at (x, y), heaped with food."""
    r, h = w / 2, w * .42
    return (f'<path d="M{x - r * .92:g},{y - h:g} Q{x - r * .5:g},{y - h - w * heap:g} {x:g},{y - h - w * heap * .8:g} Q{x + r * .55:g},{y - h - w * heap:g} {x + r * .92:g},{y - h:g} Z" fill="{fill}" {O}/>'
            f'<path d="M{x - r:g},{y - h:g} H{x + r:g} Q{x + r * .85:g},{y:g} {x + r * .35:g},{y:g} H{x - r * .35:g} Q{x - r * .85:g},{y:g} {x - r:g},{y - h:g} Z" fill="{c}" {O}/>')


def pumpkin_pie(x, y, w, cream=True):
    """A pumpkin (or sweet potato) pie in its dish, w pixels wide, its middle at (x, y), seen a little from
    above, with a spoon of `cream`."""
    r = w / 2
    g = f'<path d="M{x - r:g},{y} L{x - r * .8:g},{y + w * .2:g} Q{x},{y + w * .27:g} {x + r * .8:g},{y + w * .2:g} L{x + r:g},{y} Z" fill="#e8edf2" {O}/>'
    g += f'<ellipse cx="{x}" cy="{y}" rx="{r:g}" ry="{w * .19:g}" fill="{PIE_CRUST}" {O}/><ellipse cx="{x}" cy="{y}" rx="{r * .8:g}" ry="{w * .135:g}" fill="#cf6f22" stroke="#a9551a" stroke-width="2.5"/>'
    if not cream: return g
    return g + f'<path d="M{x - 41},{y + 3} q-3,-13 9,-13 q8,-12 16,0 q12,0 9,13 q-17,7 -34,0 Z" fill="{PAPER}" {O}/>'


def table_top(x0, x1, far, near, skew, fill):
    """The top of a long table seen a little from above: its far edge from x0 to x1 at `far`, its near edge at
    `near`, `skew` wider at each end."""
    return f'<path d="M{x0},{far} H{x1} L{x1 + skew},{near} H{x0 - skew} Z" fill="{fill}" {O}/>'


def on_table(x0, x1, far, near, inset):
    """Where a flat thing lying on a table top seen a little from above puts its point (u, v), u across from 0
    to 1 and v from its far edge to its near one: its far edge runs x0 + inset to x1 - inset at `far`, its near
    edge x0 to x1 at `near`."""
    return lambda u, v: (x0 + inset * (1 - v) + (x1 - x0 - 2 * inset * (1 - v)) * u, far + (near - far) * v)


def table_path(at, pts):
    """The path through the points (u, v) of a flat thing that `on_table` placed, closed."""
    return "M" + " L".join(f"{a:.1f},{b:.1f}" for a, b in (at(u, v) for u, v in pts)) + " Z"


def plate(x, y, w=92):
    return f'<ellipse cx="{x}" cy="{y}" rx="{w / 2}" ry="{w * .15:g}" fill="#fff" {O}/><ellipse cx="{x}" cy="{y}" rx="{w * .32:g}" ry="{w * .085:g}" fill="none" stroke="#c9b38c" stroke-width="2.5"/>'

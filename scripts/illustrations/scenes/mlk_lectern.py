"""The second concept for the MLK Day observance (mlk_observance.py has the event, the first concept and the
photographs both are drawn from): from the front corner of the stage, close up, the lectern stands ready for the
keynote, its pages open, and the community choir rises behind it.

The lectern is drawn from Madison365's photograph of the 2019 observance (madison365.com/?p=42188): a pale wood
desk on a narrower column, a thin bent microphone. Everyone is invented, and nobody stands at the lectern, so no real
speaker is suggested. The choir gets smaller to the left, away from us, which leaves the badge's corner dark.
"""
from ..parts import *
from .mlk_observance import (ARCH, ARCH_LIGHT, ARCH_SHADE, BLACKS_WORN, BOARDS, BOARDS2, GREENS_WORN, PANEL, REDS_WORN, RISER,
                             STAGE_DARK, STAGE_GLOW, VELVET, VELVET_DARK, WALL, singer)

HORIZON, EYE = 676, .70            # our eye level on the canvas, and how high it is over the stage, in metres
NEAR, FAR = 245, 200               # pixels per metre at the right and the left end of the front row
RIGHT, LEFT = 752, 84              # where those two ends stand
RISES, DEEPER = (0, .2, .5), .04   # how high each row stands, in metres, and how much smaller each is, being farther back


def spot(t, row):
    """x, the feet's y and the pixels per metre of a place `t` of the way (0 right, 1 left) along a row."""
    p = 1 / ((1 - t) / NEAR + t / FAR)
    x = LEFT + (RIGHT - LEFT) * (p - FAR) / (NEAR - FAR)
    p *= 1 - DEEPER * row
    return x, HORIZON + (EYE - RISES[row]) * p, p


def stage():
    """The dark stage with its row of lights, the boards, and at the right the side curtain and the foot of the arch."""
    g = f'<defs><radialGradient id="stage" cx=".34" cy=".6" r=".5"><stop offset="0" stop-color="{STAGE_GLOW}"/><stop offset="1" stop-color="{STAGE_DARK}"/></radialGradient></defs>'
    g += f'<rect width="{W}" height="{H}" fill="url(#stage)"/>'
    g += "".join(f'<path d="M{x},-10 V742" stroke="{STAGE_GLOW}" stroke-width="7" opacity=".55"/>' for x in range(26, 830, 58))      # the folds of the black curtain at the back
    g += f'<path d="M-10,742 H{W} V{H + 10} H-10 Z" fill="{BOARDS}" {O}/>' + "".join(f'<path d="M-10,{y} H900" stroke="{BOARDS2}" stroke-width="2.5"/>' for y in (772, 806, 848))
    g += "".join(f'<path d="M{x - 14},100 L{x - 190},790 H{x + 90} L{x + 14},100 Z" fill="{LIT}" opacity=".08"/>' for x in (490, 610, 730))
    g += outlined("M430,48 H840", "#4a5168", 8, 2.5)
    for x in (490, 610, 730):
        g += f'<path d="M{x},50 V64" stroke="{NAVY}" stroke-width="6"/><path d="M{x - 15},64 H{x + 15} L{x + 20},102 H{x - 20} Z" fill="#39415c" {O}/><ellipse cx="{x}" cy="102" rx="20" ry="7" fill="{LIT}" {O}/>'
    g += f'<path d="M830,-10 H900 V850 H838 Q822,420 830,-10 Z" fill="{VELVET}" {O}/>' + "".join(f'<path d="M{x},-10 Q{x - 7},420 {x + 4},846" fill="none" stroke="{VELVET_DARK}" stroke-width="7"/>' for x in (850, 872))
    return g + f'<path d="M892,-10 V872 H1096 V-10 Z" fill="{ARCH}" {O}/><path d="M910,-10 V868" stroke="{ARCH_LIGHT}" stroke-width="14"/><path d="M1064,-10 V868" stroke="{ARCH_SHADE}" stroke-width="9"/><path d="M1096,-10 V872 H{W + 10} V-10 Z" fill="{WALL}" {O}/>'


def riser(row):
    """The step a row stands on: its lit edge and its front, smaller to the left."""
    (xr, yr, pr), (xl, yl, pl) = spot(-.12, row), spot(1.1, row)
    up = RISES[row] - RISES[row - 1]
    return (f'<path d="M{xl:.0f},{yl:.0f} L{xr:.0f},{yr:.0f} V{yr + up * pr + 8:.0f} L{xl:.0f},{yl + up * pl + 8:.0f} Z" fill="{RISER}" {O}/>'
            f'<path d="M{xl:.0f},{yl:.0f} L{xr:.0f},{yr:.0f} v11 L{xl:.0f},{yl + 9:.0f} Z" fill="{SILVER}" {O}/>')


# each row from the right (nobody stands right behind the microphone): how far along it (0 to 1), skin, hair, long hair, pose
ROWS = (((0, SKIN_LIGHT, CHESTNUT, True, "sheet"), (.2, SKIN_DARKEST, ESPRESSO, False, "sheet"), (.4, SKIN_LIGHTEST, FROST, False, "clap"),
         (.8, SKIN_LIGHTEST, SANDY, True, "sheet"), (1, SKIN_DARKEST, ASH, False, "sheet")),
        ((.1, SKIN_DARK, ASH, False, "clap"), (.3, SKIN_LIGHTEST, HAZEL, True, "sheet"), (.5, SKIN_DARKEST, ESPRESSO, False, "sheet"),
         (.7, SKIN_LIGHT, UMBER, False, "sheet"), (.9, SKIN_DARK, ESPRESSO, False, "down")),
        ((0, SKIN_LIGHTEST, FROST, True, "clap"), (.2, SKIN_DARKEST, ESPRESSO, True, "clap"), (.4, SKIN_LIGHT, ESPRESSO, False, "clap")))


def choir_near():
    """The near end of the choir, the back row first: greens at the far left, then black, then reds nearest us."""
    g = ""
    for row in (2, 1, 0):
        if row: g += riser(row)
        for k, (t, skin, hair, long, pose) in reversed(list(enumerate(ROWS[row]))):
            x, y, p = spot(t, row)
            worn = REDS_WORN if t < .34 else BLACKS_WORN if t < .66 else GREENS_WORN
            g += singer(round(x, 1), round(y, 1), 1.7 * p / 209, worn[(k + row) % len(worn)], skin, hair, long, pose)
    return g


def big_lectern(x, p=300):
    """The lectern close up, p pixels per metre: a deep desk of pale wood on a column, open pages, a thin bent microphone."""
    foot, top = HORIZON + EYE * p, HORIZON + (EYE - 1.14) * p
    a, b, c = .37 * p, .3 * p, .15 * p                                    # half widths: the desk, its underside, the column
    g = f'<ellipse cx="{x}" cy="{foot:.0f}" rx="{.33 * p:.0f}" ry="13" fill="#000" opacity=".25"/>'
    g += outlined(f"M{x + 66},{top + 8:.0f} q8,-44 -24,-58", SILVER, 5, 2.5) + f'<ellipse cx="{x + 38}" cy="{top - 52:.0f}" rx="11" ry="7" fill="{SILVER}" transform="rotate(20 {x + 38} {top - 52:.0f})" {O}/>'
    g += f'<path d="M{x - c:.0f},{top + 80:.0f} H{x + c:.0f} L{x + c + 6:.0f},{foot - 18:.0f} H{x - c - 6:.0f} Z" fill="{LIGHT_WOOD}" {O}/><path d="M{x + c * .45:.0f},{top + 82:.0f} H{x + c:.0f} L{x + c + 6:.0f},{foot - 18:.0f} H{x + c * .5:.0f} Z" fill="{LIGHT_WOOD2}"/>'
    g += f'<rect x="{x - .27 * p:.0f}" y="{foot - 20:.0f}" width="{.54 * p:.0f}" height="20" fill="{LIGHT_WOOD2}" {O}/>'
    g += f'<path d="M{x - 62},{top + 6:.0f} l8,-15 q24,-8 54,3 q30,-11 54,-3 l8,15 Z" fill="{PAPER}" {O}/><path d="M{x},{top - 5:.0f} v10" stroke="{NAVY}" stroke-width="2.5"/>'        # the pages, over the desk's edge
    g += f'<path d="M{x - a:.0f},{top + 4:.0f} H{x + a:.0f} L{x + a + 8:.0f},{top + 50:.0f} H{x - a - 8:.0f} Z" fill="{CUT_WOOD}" {O}/><path d="M{x - a - 8:.0f},{top + 50:.0f} H{x + a + 8:.0f} L{x + b:.0f},{top + 84:.0f} H{x - b:.0f} Z" fill="{LIGHT_WOOD2}" {O}/>'
    place("lectern", x - a - 8, top - 58, x + a + 8, foot)
    return g


def scene_mlk_lectern():
    c = focal_group(choir_near() + big_lectern(257), "the lectern before the choir", 14)
    return stage() + lowered(c, 1) + panel(*PANEL)

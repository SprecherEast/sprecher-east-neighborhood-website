"""The Candlelight Hike at Aldo Leopold Nature Center and Edna Taylor Conservation Park, Jan. 16, 2027, from
the organizers' pages (aldoleopoldnaturecenter.org/event/candlelight-hike and the City of Madison Parks
event page): at dusk a family in winter coats walks up a snowy trail between rows of small glowing lights,
the bare oaks dark against the last of the sunset.

Drawn from the nature center's photographs of the event on its event page and front page: a pale sky over
finely branched black trees, squat cups that each light a pool of snow along the trail's edge, dry stems
beside it, walkers in long quilted coats and knit hats; one wears the snowshoes the organizers lend. The
top-left corner is open sky, for the date badge.
"""
import math

from ..parts import *
from ..props import s_person

PANEL = (["Candlelight", "hike"], ["Sat., Jan. 16", "4:30 to 7 p.m.", "Free, no sign-up", "330 Femrite Drive", "Shuttle: Ahuska Park"])
WOODS, WOODS2 = "#1f2742", "#2f3a5a"
DUSK_SNOW, TRAIL = "#9fb0cc", "#d3ddeb"
FLAME, AMBER = "#ffd76a", "#f39a2e"
PPM = 175          # the pair in front; whoever is farther up the trail is drawn smaller
HORIZON = 530
SPAN = H + 10 - HORIZON


def dusk():
    """The sky just after sunset, the far woods and the snow, across the whole canvas."""
    return (f'<defs><linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3a63"/><stop offset=".5" stop-color="#7c86a8"/><stop offset=".85" stop-color="#f0b483"/><stop offset="1" stop-color="#fbd9a6"/></linearGradient>'
            f'<radialGradient id="glow"><stop offset="0" stop-color="{FLAME}" stop-opacity=".95"/><stop offset=".45" stop-color="{AMBER}" stop-opacity=".5"/><stop offset="1" stop-color="{AMBER}" stop-opacity="0"/></radialGradient></defs>'
            f'<rect width="{W}" height="{HORIZON + 20}" fill="url(#dusk)"/>'
            f'<path d="M-10,{HORIZON + 30} V{HORIZON - 30} ' + "q30,-34 62,-6 q22,-30 50,2 q34,-26 58,4 " * 10 + f'V{HORIZON + 30} Z" fill="{WOODS2}"/>'
            f'<path d="M-10,{HORIZON} Q400,{HORIZON - 12} 800,{HORIZON + 2} T{W + 10},{HORIZON - 4} V{H + 10} H-10 Z" fill="{DUSK_SNOW}" {O}/>')


def candle(x, y, h):
    """One light in a squat frosted cup h pixels tall on the snow at (x, y), and the pool of light around it."""
    return (f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{h * 2.6:.1f}" ry="{h * .85:.1f}" fill="url(#glow)"/><ellipse cx="{x:.1f}" cy="{y - h * .5:.1f}" rx="{h * 1.3:.1f}" ry="{h * 1.2:.1f}" fill="url(#glow)" opacity=".6"/>'
            f'<path d="M{x - h * .52:.1f},{y - h:.1f} H{x + h * .52:.1f} L{x + h * .43:.1f},{y:.1f} H{x - h * .43:.1f} Z" fill="#fff0c2" stroke="{NAVY}" stroke-width="{max(1.2, h / 13):.1f}" stroke-linejoin="round"/>'
            f'<path d="M{x:.1f},{y - h * .88:.1f} q{h * .3:.1f},{h * .36:.1f} 0,{h * .66:.1f} q{-h * .3:.1f},{-h * .3:.1f} 0,{-h * .66:.1f} Z" fill="{AMBER}"/>')


def middle(f):
    """The trail's middle at depth f: 0 at the woods, 1 at the front; one gentle S."""
    return 655 - 228 * f ** .8 + 34 * math.sin(2 * math.pi * f ** .62) * f ** .35


def half(f):
    return 321 * f ** 1.12


def trail():
    """The packed trail and the lights just outside both of its edges, at matching depths."""
    fs = [k / 60 for k in range(61)]
    side = lambda d: [(middle(f) + d * half(f), HORIZON + SPAN * f) for f in fs]
    g = f'<path d="M{" L".join(f"{x:.1f},{y:.1f}" for x, y in side(-1) + side(1)[::-1])} Z" fill="{TRAIL}" {O}/>'
    for f in (.05, .1, .17, .26, .43, .575, .78):
        h = 6 + 27 * f
        g += "".join(candle(middle(f) + d * (half(f) + h * .52 + 5 + 12 * f), HORIZON + SPAN * f, h) for d in (-1, 1))
    place("trail", 130, HORIZON, 800, H - 40)
    return g


def stems(x, y, h, n=9):
    """Dry prairie stems at the trail's edge, h pixels tall."""
    return "".join(f'<path d="M{x + k * 9},{y + (k * 5) % 9} q{(k - n / 2) * 3:g},{-h * .55:g} {(k - n / 2) * 9:g},{-h * (.72 + .07 * ((k * 3) % 5)):g}" fill="none" stroke="{"#6f5148" if k % 2 else "#8a6650"}" stroke-width="4" stroke-linecap="round"/>' for k in range(n))


def scene_candle_trail():
    s, kid, far = s_person(PPM, 1.74), s_person(PPM, 1.24, 15), s_person(PPM * .84, 1.66)
    c = bare_tree(746, HORIZON + 14, 440, WOODS, fine=True) + bare_tree(502, HORIZON + 8, 200, WOODS, fine=True)
    c += bare_tree(70, HORIZON + 6, 112, WOODS, fine=True) + bare_tree(196, HORIZON + 6, 98, WOODS, fine=True)
    c = focal(c + trail(), "a snowy trail lined with glowing lights")
    c += stems(46, 846, 140, 7)
    c += person(570, 700, far, shirt="#8a3f9c", pants=NAVY, skin=SKIN_LIGHTEST, hair="#8a5a2b", cap=RED, walk={"mittens": YEL, "snowshoes": True})
    hold = (398, 694)                                        # hand in hand
    c += person(446, 806, kid, shirt="#e8772e", pants="#2b3556", skin=SKIN_DARK, hr=15, cap="#3a9a5c", child=True, walk={"mittens": RED, "holds": hold})
    c += person(322, 812, s, shirt="#3f7fb5", pants=NAVY, skin=SKIN_DARK, cap=YEL, walk={"mittens": "#2b3556", "scarf": RED, "leads": hold})
    return dusk() + lowered(c, 1) + panel(*PANEL)

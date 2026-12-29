"""Garver Feed Mill's 120th birthday, Sat., Jan. 16, 2027 (garverfeedmill.com/events, "Garver Turns 120! Open House
& Neighborhood Fundraiser", from 3 p.m., and the mill's own poster: free, live music, food and drink, kids'
activities): at dusk a family walks up to the lit mill, a birthday banner over its door.

The mill is the established front (places.garver_end). Dusk after the Goodman Community Center's photograph of
the mill in the evening, its windows and lamps glowing. The banner's words are ours, after the birthday toast in the
program; no logo is drawn. The winter market's picture is inside, by day; this one is outside, in the evening.
The top-left corner is open sky, for the date badge.
"""
from ..parts import *
from ..places import garver_end
from ..props import s_person

PANEL = (["Garver", "turns 120"], ["Sat., Jan. 16", "From 3 p.m.", "Free open house", "Live music, kids' fun", "3241 Garver Green"])
WOODS = "#1f2742"
PPM = 178          # the family in front; the mill is farther off, drawn smaller


def banner(x0, x1, y, h, text):
    """A cloth banner tied at its corners, sagging a little."""
    g = "".join(f'<path d="M{x},{y + 4} l{d * 16},-14" stroke="{NAVY}" stroke-width="4"/>' for x, d in ((x0 + 4, -1), (x1 - 4, 1)))
    g += f'<path d="M{x0},{y} Q{(x0 + x1) / 2},{y + 10} {x1},{y} V{y + h} Q{(x0 + x1) / 2},{y + h + 10} {x0},{y + h} Z" fill="{YEL}" {O}/>'
    return g + text_in(text, (x0 + 8, y + 6, x1 - 8, y + h + 4), 46, role="lettering")


def balloon(x, y, hand, c, r=30):
    """A birthday balloon on a string held at `hand`."""
    return (f'<path d="M{x},{y + r + 6} Q{x + 10},{(y + hand[1]) / 2:g} {hand[0]},{hand[1]}" fill="none" stroke="#e8edf4" stroke-width="3"/>'
            f'<ellipse cx="{x}" cy="{y}" rx="{r * .86:g}" ry="{r}" fill="{c}" {O}/><path d="M{x - 6},{y + r + 7} l6,-8 l6,8 Z" fill="{c}" {O}/><ellipse cx="{x - r * .3:g}" cy="{y - r * .35:g}" rx="5" ry="9" fill="#fff" opacity=".6"/>')


def scene_garver_birthday():
    horizon, ground = 640, 742
    c = bare_tree(300, horizon + 12, 190, WOODS, fine=True) + bare_tree(96, horizon + 8, 160, WOODS, fine=True)
    c += focal(garver_end(ground, 68, 446), "Garver Feed Mill, lit for its birthday")
    c += f'<path d="M446,{ground} H{W + 10} V{ground + 40} L446,{ground + 12} Z" fill="{DUSK_SNOW}"/><path d="M446,{ground} H{W + 10}" stroke="{NAVY}" stroke-width="3"/><path d="M596,{ground} H880 L620,{H + 6} H10 Z" fill="#d3ddeb" {O}/>'     # the cleared walk to the steps
    c += f'<ellipse cx="735" cy="{ground + 14}" rx="190" ry="34" fill="url(#glow)" opacity=".8"/>'
    c += banner(546, 905, 398, 60, "HAPPY 120TH!")
    c += bulbs(446, 905, 168, 22, 11)
    far, s, kid = s_person(PPM * .86, 1.68), s_person(PPM, 1.74), s_person(PPM, 1.24, 15)
    c += person(596, 806, far, shirt="#3a9a5c", pants=NAVY, hair="#2a1d17", cap=RED, walk={"mittens": YEL})
    hold, string = (312, 736), (418, 716)
    c += balloon(404, 566, string, RED, 28)
    c += person(362, 850, kid, shirt="#e8772e", pants="#2b3556", hair="#c98f4a", cap="#4f8fc0", hr=15, child=True, walk={"mittens": RED, "holds": hold, "leads": string})
    c += person(236, 854, s, shirt="#7d5ba6", pants=NAVY, hair="#8a5a2b", cap=YEL, walk={"mittens": "#2b3556", "scarf": "#3a9a5c", "leads": hold})
    return dusk(horizon) + lowered(c, 1) + panel(*PANEL)
